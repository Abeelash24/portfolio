import { getPublishedSnapshot } from "../services/portfolio.js";
import { errorResponse, jsonResponse, readJsonBody } from "../utils/http.js";
import { cleanStr, validateEmail } from "../utils/validation.js";

export async function handlePublicRoutes(request, env, pathname) {
  const method = request.method.toUpperCase();

  if (pathname === "/api/portfolio" && method === "GET") {
    const data = await getPublishedSnapshot(env.DB);
    return jsonResponse(data, 200, {
      "Cache-Control": "public, max-age=30, must-revalidate",
    });
  }

  if (pathname === "/api/contact" && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);
    const name = cleanStr(body.name, 120);
    const email = cleanStr(body.email, 160);
    const message = cleanStr(body.message, 3000);
    if (!name || !validateEmail(email) || !message) {
      return errorResponse("Name, valid email, and message are required.", 400);
    }
    // Modular hook: email delivery (e.g. Resend) or D1 inbox can be wired here.
    return jsonResponse({
      ok: true,
      message: "Thank you! Your message has been received.",
    });
  }

  return null;
}
