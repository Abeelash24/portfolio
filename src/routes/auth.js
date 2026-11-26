import {
  authenticateAdmin,
  checkRateLimit,
  clearRateLimit,
  createAdminUser,
  createSession,
  destroySession,
  getAdminUserCount,
  getAuthenticatedSession,
  recordFailedLogin,
} from "../services/auth.js";
import { errorResponse, jsonResponse, readJsonBody } from "../utils/http.js";
import { cleanStr, validateEmail } from "../utils/validation.js";

export async function handleAuthRoutes(request, env, pathname) {
  const method = request.method.toUpperCase();

  if (pathname === "/api/auth/setup-status" && method === "GET") {
    const count = await getAdminUserCount(env.DB);
    return jsonResponse({
      needsSetup: count === 0,
      requiresSetupToken: Boolean(env.ADMIN_SETUP_TOKEN),
    });
  }

  if (pathname === "/api/auth/setup" && method === "POST") {
    const count = await getAdminUserCount(env.DB);
    if (count > 0) {
      return errorResponse("Initial admin setup has already been completed.", 403);
    }

    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);

    if (env.ADMIN_SETUP_TOKEN) {
      const provided = cleanStr(body.setupToken, 200);
      if (!provided || provided !== env.ADMIN_SETUP_TOKEN) {
        return errorResponse("Invalid setup token.", 403);
      }
    }

    const username = cleanStr(body.username, 60);
    const email = cleanStr(body.email, 160);
    const password = String(body.password || "");

    if (!username || username.length < 3) {
      return errorResponse("Username must be at least 3 characters.", 400);
    }
    if (!validateEmail(email)) {
      return errorResponse("Valid email is required.", 400);
    }
    if (password.length < 8) {
      return errorResponse("Password must be at least 8 characters.", 400);
    }

    const user = await createAdminUser(env.DB, { username, email, password });
    const session = await createSession(env.DB, user.id, request);

    return jsonResponse(
      { user, csrfToken: session.csrfToken, expiresAt: session.expiresAt },
      201,
      { "Set-Cookie": session.cookie }
    );
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);

    const identifier = cleanStr(body.identifier || body.email || body.username, 160);
    const password = String(body.password || "");
    if (!identifier || !password) {
      return errorResponse("Email/username and password are required.", 400);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "local";
    const rateKey = `${ip}:${identifier.toLowerCase()}`;
    const rate = await checkRateLimit(env.DB, rateKey);
    if (!rate.allowed) {
      return jsonResponse(
        { error: `Too many login attempts. Try again in ${rate.retryAfterSec} seconds.` },
        429,
        { "Retry-After": String(rate.retryAfterSec) }
      );
    }

    const user = await authenticateAdmin(env.DB, identifier, password);
    if (!user) {
      await recordFailedLogin(env.DB, rateKey);
      return errorResponse("Invalid credentials.", 401);
    }

    await clearRateLimit(env.DB, rateKey);
    const session = await createSession(env.DB, user.id, request);

    return jsonResponse(
      { user, csrfToken: session.csrfToken, expiresAt: session.expiresAt },
      200,
      { "Set-Cookie": session.cookie }
    );
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    const clearCookie = await destroySession(request, env.DB);
    return jsonResponse({ ok: true }, 200, { "Set-Cookie": clearCookie });
  }

  if (pathname === "/api/auth/me" && method === "GET") {
    const session = await getAuthenticatedSession(request, env.DB);
    if (!session) {
      return errorResponse("Not authenticated.", 401);
    }
    return jsonResponse({
      user: session.user,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    });
  }

  return null;
}
