import { getAuthenticatedSession } from "./services/auth.js";
import { handleAuthRoutes } from "./routes/auth.js";
import { handlePublicRoutes } from "./routes/public.js";
import { handleAdminRoutes } from "./routes/admin.js";
import { errorResponse, withSecurityHeaders } from "./utils/http.js";

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const pathname = url.pathname;

      // 1. API routes
      if (pathname.startsWith("/api/")) {
        const authRes = await handleAuthRoutes(request, env, pathname);
        if (authRes) return authRes;

        const pubRes = await handlePublicRoutes(request, env, pathname);
        if (pubRes) return pubRes;

        const adminRes = await handleAdminRoutes(request, env, pathname);
        if (adminRes) return adminRes;

        return errorResponse("API endpoint not found.", 404);
      }

      // 2. Authenticated live preview of the real public portfolio using draft data
      if (pathname === "/preview" || pathname === "/preview/") {
        const session = await getAuthenticatedSession(request, env.DB);
        if (!session) {
          return Response.redirect(new URL("/admin/login", url.origin).toString(), 302);
        }
        const assetReq = new Request(new URL("/index.html", url.origin), {
          method: "GET",
          headers: request.headers,
        });
        const assetRes = await env.ASSETS.fetch(assetReq);
        let html = await assetRes.text();

        const previewBanner = `
<meta name="portfolio-preview" content="true">
<style>
#preview-mode-bar{position:fixed;bottom:16px;left:16px;z-index:99999;background:rgba(13,13,34,0.94);color:#00f7ff;border:1px solid #00f7ff;border-radius:12px;padding:10px 16px;font-family:Poppins,sans-serif;font-size:13px;display:flex;align-items:center;gap:12px;box-shadow:0 0 24px rgba(0,247,255,0.35);backdrop-filter:blur(10px);}
#preview-mode-bar a{color:#050510;background:#00f7ff;padding:5px 12px;border-radius:8px;text-decoration:none;font-weight:600;}
</style>
<div id="preview-mode-bar">
  <span><strong>PREVIEW MODE</strong> (Private Draft)</span>
  <a href="/admin">Back to Dashboard</a>
</div>`;

        html = html.replace("</body>", `${previewBanner}\n</body>`);
        return new Response(html, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        });
      }

      // 4. Admin login page
      if (pathname === "/admin/login" || pathname === "/admin/login.html") {
        const session = await getAuthenticatedSession(request, env.DB);
        if (session) {
          return Response.redirect(new URL("/admin", url.origin).toString(), 302);
        }
        const loginAsset = await env.ASSETS.fetch(
          new Request(new URL("/admin/login.html", url.origin), { method: "GET", headers: request.headers })
        );
        return withSecurityHeaders(loginAsset, { "Cache-Control": "no-store" });
      }

      // 5. Protected Admin Dashboard (/admin, /admin/, /admin/index.html)
      if (pathname === "/admin" || pathname === "/admin/" || pathname === "/admin/index.html") {
        const session = await getAuthenticatedSession(request, env.DB);
        if (!session) {
          return Response.redirect(new URL("/admin/login", url.origin).toString(), 302);
        }
        const dashAsset = await env.ASSETS.fetch(
          new Request(new URL("/admin/index.html", url.origin), { method: "GET", headers: request.headers })
        );
        return withSecurityHeaders(dashAsset, {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        });
      }

      // 6. All other static assets (existing public portfolio, /admin/admin.css, /admin/admin.js, etc.)
      const res = await env.ASSETS.fetch(request);
      return withSecurityHeaders(res);
    } catch (err) {
      console.error("Worker error:", err);
      return errorResponse("Internal server error.", 500);
    }
  },
};
