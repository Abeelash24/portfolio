import {
  buildSessionCookie,
  clearSessionCookie,
  errorResponse,
  isHttpsRequest,
  parseCookies,
} from "../utils/http.js";
import { hashPassword, randomToken, sha256Hex, verifyPassword } from "../utils/crypto.js";

export const SESSION_COOKIE_NAME = "portfolio_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_WINDOW_MINUTES = 15;

export async function getAdminUserCount(db) {
  const row = await db.prepare("SELECT COUNT(*) AS cnt FROM admin_users").first();
  return row?.cnt || 0;
}

export async function checkRateLimit(db, rateKey) {
  const row = await db
    .prepare("SELECT attempts, window_start, locked_until FROM login_rate_limits WHERE rate_key = ?")
    .bind(rateKey)
    .first();

  if (!row) return { allowed: true };

  if (row.locked_until) {
    const lockedUntilMs = Date.parse(row.locked_until + "Z");
    if (!Number.isNaN(lockedUntilMs) && lockedUntilMs > Date.now()) {
      const retryAfterSec = Math.ceil((lockedUntilMs - Date.now()) / 1000);
      return { allowed: false, retryAfterSec };
    }
  }
  return { allowed: true };
}

export async function recordFailedLogin(db, rateKey) {
  const existing = await db
    .prepare("SELECT attempts, window_start FROM login_rate_limits WHERE rate_key = ?")
    .bind(rateKey)
    .first();

  const windowCutoff = Date.now() - LOCK_WINDOW_MINUTES * 60 * 1000;
  let attempts = 1;

  if (existing && Date.parse(existing.window_start + "Z") > windowCutoff) {
    attempts = (existing.attempts || 0) + 1;
  }

  const lockedUntil =
    attempts >= MAX_LOGIN_ATTEMPTS
      ? new Date(Date.now() + LOCK_WINDOW_MINUTES * 60 * 1000).toISOString().replace("T", " ").slice(0, 19)
      : null;

  await db
    .prepare(
      `INSERT INTO login_rate_limits (rate_key, attempts, window_start, locked_until)
       VALUES (?, ?, datetime('now'), ?)
       ON CONFLICT(rate_key) DO UPDATE SET
         attempts = excluded.attempts,
         window_start = CASE WHEN ? = 1 THEN datetime('now') ELSE login_rate_limits.window_start END,
         locked_until = excluded.locked_until`
    )
    .bind(rateKey, attempts, lockedUntil, attempts === 1 ? 1 : 0)
    .run();
}

export async function clearRateLimit(db, rateKey) {
  await db.prepare("DELETE FROM login_rate_limits WHERE rate_key = ?").bind(rateKey).run();
}

export async function createAdminUser(db, { username, email, password }) {
  const passwordHash = await hashPassword(password);
  const res = await db
    .prepare(
      `INSERT INTO admin_users (username, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')`
    )
    .bind(username, email.toLowerCase(), passwordHash)
    .run();
  return {
    id: res.meta?.last_row_id,
    username,
    email: email.toLowerCase(),
    role: "admin",
  };
}

export async function authenticateAdmin(db, identifier, password) {
  const idLower = identifier.trim().toLowerCase();
  const user = await db
    .prepare(
      `SELECT id, username, email, password_hash, role
       FROM admin_users
       WHERE lower(email) = ? OR lower(username) = ?
       LIMIT 1`
    )
    .bind(idLower, idLower)
    .first();

  if (!user) return null;
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
  };
}

export async function createSession(db, userId, request) {
  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const csrfToken = randomToken(24);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);

  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const ua = (request.headers.get("User-Agent") || "").slice(0, 250);

  await db
    .prepare(
      `INSERT INTO admin_sessions (user_id, token_hash, csrf_token, ip_address, user_agent, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(userId, tokenHash, csrfToken, ip, ua, expiresAt)
    .run();

  const cookie = buildSessionCookie(
    SESSION_COOKIE_NAME,
    rawToken,
    SESSION_TTL_SECONDS,
    isHttpsRequest(request)
  );

  return { rawToken, csrfToken, expiresAt, cookie };
}

export async function getAuthenticatedSession(request, db) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare(
      `SELECT s.id AS session_id, s.csrf_token, s.expires_at,
              u.id AS user_id, u.username, u.email, u.role
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.user_id
       WHERE s.token_hash = ?
       LIMIT 1`
    )
    .bind(tokenHash)
    .first();

  if (!row) return null;

  const expMs = Date.parse(row.expires_at + "Z");
  if (Number.isNaN(expMs) || expMs <= Date.now()) {
    await db.prepare("DELETE FROM admin_sessions WHERE id = ?").bind(row.session_id).run();
    return null;
  }

  return {
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
    user: {
      id: row.user_id,
      username: row.username,
      email: row.email,
      role: row.role,
    },
  };
}

export async function destroySession(request, db) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return clearSessionCookie(SESSION_COOKIE_NAME, isHttpsRequest(request));
}

export async function requireAdmin(request, env) {
  const session = await getAuthenticatedSession(request, env.DB);
  if (!session) {
    return { error: errorResponse("Authentication required.", 401) };
  }

  // Enforce CSRF token on all state-changing admin API requests
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const csrfHeader = request.headers.get("X-CSRF-Token");
    if (!csrfHeader || csrfHeader !== session.csrfToken) {
      return { error: errorResponse("Invalid or missing CSRF token.", 403) };
    }
  }

  return { session };
}
