import { requireAdmin } from "../services/auth.js";
import { errorResponse, jsonResponse, SECURITY_HEADERS } from "../utils/http.js";
import { ALLOWED_MEDIA_TYPES, cleanStr } from "../utils/validation.js";

function sanitizeFilename(name) {
  return String(name || "file")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

function validateMagicBytes(mimeType, buf) {
  const bytes = new Uint8Array(buf.slice(0, 12));
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (mimeType === "application/pdf") {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  return false;
}

export async function handleMediaPublicRoute(request, env, pathname) {
  if (!pathname.startsWith("/media/") || request.method.toUpperCase() !== "GET") {
    return null;
  }
  const key = decodeURIComponent(pathname.slice("/media/".length));
  if (!key || key.includes("..") || key.startsWith("/")) {
    return errorResponse("Invalid media key.", 400);
  }

  if (!env.MEDIA_BUCKET) {
    return errorResponse("R2 media bucket is not configured.", 503);
  }

  const obj = await env.MEDIA_BUCKET.get(key);
  if (!obj) {
    return errorResponse("Media not found.", 404);
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("ETag", obj.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }

  return new Response(obj.body, { status: 200, headers });
}

export async function handleMediaAdminRoutes(request, env, pathname) {
  const method = request.method.toUpperCase();

  if (pathname === "/api/admin/media" && method === "GET") {
    const auth = await requireAdmin(request, env);
    if (auth.error) return auth.error;

    const category = cleanStr(new URL(request.url).searchParams.get("category"), 40);
    const res = category
      ? await env.DB.prepare("SELECT * FROM media WHERE category = ? ORDER BY id DESC").bind(category).all()
      : await env.DB.prepare("SELECT * FROM media ORDER BY id DESC").all();

    return jsonResponse({ items: res?.results || [] });
  }

  if (pathname === "/api/admin/media" && method === "POST") {
    const auth = await requireAdmin(request, env);
    if (auth.error) return auth.error;

    if (!env.MEDIA_BUCKET) {
      return errorResponse("R2 media bucket is not configured.", 503);
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const category = cleanStr(formData.get("category") || "general", 40) || "general";
    const replaceId = formData.get("replaceId");

    if (!file || typeof file === "string") {
      return errorResponse("No file uploaded.", 400);
    }

    const rule = ALLOWED_MEDIA_TYPES[file.type];
    if (!rule) {
      return errorResponse("Unsupported file type. Allowed: JPG, JPEG, PNG, WebP, PDF.", 400);
    }
    if (file.size <= 0 || file.size > rule.maxBytes) {
      return errorResponse(`File size must be between 1 byte and ${Math.round(rule.maxBytes / (1024 * 1024))} MB.`, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    if (!validateMagicBytes(file.type, arrayBuffer)) {
      return errorResponse("File contents do not match the declared file type.", 400);
    }

    const safeName = sanitizeFilename(file.name);
    const uniquePrefix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const objectKey = `${category}/${uniquePrefix}-${safeName}`;
    const publicUrl = `/media/${objectKey}`;

    await env.MEDIA_BUCKET.put(objectKey, arrayBuffer, {
      httpMetadata: { contentType: file.type },
      customMetadata: { originalName: safeName, category },
    });

    if (replaceId) {
      const old = await env.DB.prepare("SELECT * FROM media WHERE id = ?").bind(Number(replaceId)).first();
      if (old) {
        await env.MEDIA_BUCKET.delete(old.object_key);
        await env.DB.prepare(
          `UPDATE media SET object_key = ?, original_name = ?, mime_type = ?, size_bytes = ?, category = ?, public_url = ?, uploaded_by = ?
           WHERE id = ?`
        )
          .bind(objectKey, safeName, file.type, file.size, category, publicUrl, auth.session.user.id, Number(replaceId))
          .run();
        const updated = await env.DB.prepare("SELECT * FROM media WHERE id = ?").bind(Number(replaceId)).first();
        return jsonResponse({ item: updated }, 200);
      }
    }

    const insertRes = await env.DB.prepare(
      `INSERT INTO media (object_key, original_name, mime_type, size_bytes, category, public_url, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(objectKey, safeName, file.type, file.size, category, publicUrl, auth.session.user.id)
      .run();

    const item = await env.DB.prepare("SELECT * FROM media WHERE id = ?")
      .bind(insertRes.meta?.last_row_id)
      .first();

    return jsonResponse({ item }, 201);
  }

  const deleteMatch = pathname.match(/^\/api\/admin\/media\/(\d+)$/);
  if (deleteMatch && method === "DELETE") {
    const auth = await requireAdmin(request, env);
    if (auth.error) return auth.error;

    const id = Number(deleteMatch[1]);
    const existing = await env.DB.prepare("SELECT * FROM media WHERE id = ?").bind(id).first();
    if (!existing) {
      return errorResponse("Media record not found.", 404);
    }

    if (env.MEDIA_BUCKET) {
      await env.MEDIA_BUCKET.delete(existing.object_key);
    }
    await env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id).run();

    return jsonResponse({ ok: true, deletedId: id });
  }

  return null;
}
