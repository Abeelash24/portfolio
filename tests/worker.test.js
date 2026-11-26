import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
import { hashPassword, verifyPassword } from "../src/utils/crypto.js";

function createD1Mock(sqliteDb) {
  return {
    prepare(sql) {
      return {
        _params: [],
        bind(...params) {
          this._params = params;
          return this;
        },
        async first() {
          const stmt = sqliteDb.prepare(sql);
          const row = stmt.get(...this._params);
          return row === undefined ? null : row;
        },
        async all() {
          const stmt = sqliteDb.prepare(sql);
          const results = stmt.all(...this._params);
          return { results };
        },
        async run() {
          const stmt = sqliteDb.prepare(sql);
          const info = stmt.run(...this._params);
          return {
            success: true,
            meta: {
              last_row_id: Number(info.lastInsertRowid || 0),
              changes: info.changes || 0,
            },
          };
        },
      };
    },
  };
}

function createR2Mock() {
  const store = new Map();
  return {
    async put(key, value, opts = {}) {
      const buf = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(Buffer.from(value));
      store.set(key, {
        body: buf,
        httpMetadata: opts.httpMetadata || {},
        customMetadata: opts.customMetadata || {},
        httpEtag: `"etag-${key}"`,
      });
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        body: entry.body,
        httpEtag: entry.httpEtag,
        writeHttpMetadata(headers) {
          if (entry.httpMetadata.contentType) {
            headers.set("Content-Type", entry.httpMetadata.contentType);
          }
        },
      };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function createAssetsMock() {
  const root = path.join(process.cwd(), "public");
  return {
    async fetch(req) {
      const url = new URL(req.url);
      let rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const filePath = path.join(root, rel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        return new Response("Not Found", { status: 404 });
      }
      const ext = path.extname(filePath).toLowerCase();
      const types = {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
      };
      return new Response(fs.readFileSync(filePath), {
        status: 200,
        headers: { "Content-Type": types[ext] || "application/octet-stream" },
      });
    },
  };
}

function setupEnv() {
  const sqlite = new DatabaseSync(":memory:");
  const m1 = fs.readFileSync(path.join(process.cwd(), "migrations/0001_initial_schema.sql"), "utf8");
  const m2 = fs.readFileSync(path.join(process.cwd(), "migrations/0002_seed_portfolio.sql"), "utf8");
  sqlite.exec(m1);
  sqlite.exec(m2);
  return {
    sqlite,
    env: {
      DB: createD1Mock(sqlite),
      ASSETS: createAssetsMock(),
      ENVIRONMENT: "test",
    },
  };
}

function extractCookie(res) {
  const raw = res.headers.get("Set-Cookie");
  if (!raw) return "";
  return raw.split(";")[0];
}

test("Password hashing uses PBKDF2-SHA256 with random salt", async () => {
  const h1 = await hashPassword("MySecretPass123!");
  const h2 = await hashPassword("MySecretPass123!");
  assert.match(h1, /^pbkdf2\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notEqual(h1, h2);
  assert.equal(await verifyPassword("MySecretPass123!", h1), true);
  assert.equal(await verifyPassword("WrongPass", h1), false);
});

test("Every admin endpoint enforces auth (401) and CSRF (403)", async () => {
  const { env } = setupEnv();
  const base = "https://portfolio.local";

  const protectedGets = [
    "/api/admin/dashboard",
    "/api/admin/content",
    "/api/admin/draft",
    "/api/admin/versions",
    "/api/admin/education",
    "/api/admin/skills",
    "/api/admin/projects",
    "/api/admin/certificates",
    "/api/admin/experience",
    "/api/admin/social-links",
  ];
  for (const ep of protectedGets) {
    const res = await worker.fetch(new Request(`${base}${ep}`), env);
    assert.equal(res.status, 401, `Expected 401 on unauthenticated GET ${ep}`);
  }

  // Setup & get session
  const setupRes = await worker.fetch(
    new Request(`${base}/api/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", email: "admin@example.com", password: "Password123!" }),
    }),
    env
  );
  const cookie = extractCookie(setupRes);
  const { csrfToken } = await setupRes.json();

  // Mutating endpoints must reject missing CSRF with 403
  const mutating = [
    ["PUT", "/api/admin/profile", { name: "A", professional_title: "B" }],
    ["PUT", "/api/admin/settings", { hero_greeting: "Hi" }],
    ["POST", "/api/admin/education", { institution: "X", degree: "Y" }],
    ["POST", "/api/admin/skills", { name: "Go" }],
    ["POST", "/api/admin/projects", { title: "P", description: "D" }],
    ["POST", "/api/admin/certificates", { name: "C", file_url: "c1.jpeg" }],
    ["POST", "/api/admin/experience", { company: "Co", position: "Dev" }],
    ["POST", "/api/admin/social-links", { platform: "X", url: "https://x.com" }],
    ["POST", "/api/admin/publish", {}],
  ];
  for (const [method, ep, body] of mutating) {
    const res = await worker.fetch(
      new Request(`${base}${ep}`, {
        method,
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify(body),
      }),
      env
    );
    assert.equal(res.status, 403, `Expected 403 without CSRF on ${method} ${ep}`);
  }

  // Test full CRUD across education, skills, projects, certificates, experience, social-links, profile, settings
  const headers = { "Content-Type": "application/json", Cookie: cookie, "X-CSRF-Token": csrfToken };

  for (const [ep, createBody, updateBody] of [
    ["/api/admin/education", { institution: "MIT", degree: "MSc" }, { institution: "MIT", degree: "PhD" }],
    ["/api/admin/skills", { name: "Rust", proficiency: 75 }, { name: "Rust", proficiency: 90 }],
    ["/api/admin/projects", { title: "TestProj", description: "Desc" }, { title: "TestProj2", description: "Desc2" }],
    ["/api/admin/certificates", { name: "CertA", file_url: "c1.jpeg" }, { name: "CertB", file_url: "c2.jpeg" }],
    ["/api/admin/experience", { company: "Acme", position: "Intern" }, { company: "Acme", position: "SWE" }],
    ["/api/admin/social-links", { platform: "X", url: "https://x.com/a" }, { platform: "X", url: "https://x.com/b" }],
  ]) {
    const cRes = await worker.fetch(new Request(`${base}${ep}`, { method: "POST", headers, body: JSON.stringify(createBody) }), env);
    assert.equal(cRes.status, 201, `POST ${ep}`);
    const created = await cRes.json();
    const id = created.item.id;

    const uRes = await worker.fetch(new Request(`${base}${ep}/${id}`, { method: "PUT", headers, body: JSON.stringify(updateBody) }), env);
    assert.equal(uRes.status, 200, `PUT ${ep}/${id}`);

    const dRes = await worker.fetch(new Request(`${base}${ep}/${id}`, { method: "DELETE", headers }), env);
    assert.equal(dRes.status, 200, `DELETE ${ep}/${id}`);
  }
});

test("Session expiration, GitHub URL JSON persistence, draft/preview isolation & publish", async () => {
  const { sqlite, env } = setupEnv();
  const base = "https://portfolio.local";

  // Setup admin
  const setupRes = await worker.fetch(
    new Request(`${base}/api/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "abeelash", email: "admin@example.com", password: "StrongPassword123!" }),
    }),
    env
  );
  assert.equal(setupRes.status, 201);
  const cookie = extractCookie(setupRes);
  const { csrfToken } = await setupRes.json();
  const authHeaders = { Cookie: cookie, "X-CSRF-Token": csrfToken, "Content-Type": "application/json" };

  // Update Profile with raw GitHub URLs via JSON
  const profRes = await worker.fetch(
    new Request(`${base}/api/admin/profile`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({
        name: "ABEELASH R",
        professional_title: "Full Stack Developer",
        profile_image_url: "https://raw.githubusercontent.com/Abeelash24/portfolio/main/OIP%20(2).webp",
        resume_url: "https://raw.githubusercontent.com/Abeelash24/portfolio/main/resume.pdf",
      }),
    }),
    env
  );
  assert.equal(profRes.status, 200);
  const profBody = await profRes.json();
  assert.equal(
    profBody.item.profile_image_url,
    "https://raw.githubusercontent.com/Abeelash24/portfolio/main/OIP%20(2).webp"
  );

  // Create Project with raw GitHub image URL via JSON
  const projRes = await worker.fetch(
    new Request(`${base}/api/admin/projects`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        title: "GitHub URL Project",
        description: "Uses raw GitHub image",
        image_url: "https://raw.githubusercontent.com/Abeelash24/portfolio/main/c6.png",
        is_visible: true,
      }),
    }),
    env
  );
  assert.equal(projRes.status, 201);
  assert.equal(
    (await projRes.json()).item.image_url,
    "https://raw.githubusercontent.com/Abeelash24/portfolio/main/c6.png"
  );

  // Hidden project must NOT appear on public /api/portfolio even after publish
  const hiddenProj = await worker.fetch(
    new Request(`${base}/api/admin/projects`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ title: "Secret Draft", description: "Hidden", is_visible: false }),
    }),
    env
  );
  assert.equal(hiddenProj.status, 201);
  await worker.fetch(
    new Request(`${base}/api/admin/publish`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ summary: "Publish with GitHub URLs" }),
    }),
    env
  );
  const pub = await (await worker.fetch(new Request(`${base}/api/portfolio`), env)).json();
  assert.equal(pub.projects.some((p) => p.title === "Secret Draft"), false);
  assert.equal(pub.projects.some((p) => p.title === "GitHub URL Project"), true);

  // Force session expiration in DB and verify 401
  sqlite.exec("UPDATE admin_sessions SET expires_at = '2020-01-01 00:00:00'");
  const expiredRes = await worker.fetch(new Request(`${base}/api/admin/dashboard`, { headers: { Cookie: cookie } }), env);
  assert.equal(expiredRes.status, 401);
});
