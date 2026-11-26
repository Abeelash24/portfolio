import { requireAdmin } from "../services/auth.js";
import {
  assembleWorkingSnapshot,
  getDraftSnapshot,
  publishDraft,
  restoreVersionToDraft,
  syncDraftSnapshot,
} from "../services/portfolio.js";
import { errorResponse, jsonResponse, readJsonBody } from "../utils/http.js";
import {
  cleanStr,
  validateCertificateInput,
  validateEducationInput,
  validateExperienceInput,
  validateProfileInput,
  validateProjectInput,
  validateSettingsInput,
  validateSkillInput,
  validateSocialLinkInput,
} from "../utils/validation.js";

/**
 * Generic CRUD helper for ordered list tables (education, skills, projects, certificates, experience, social_links)
 */
async function handleTableCrud({ request, env, pathname, basePath, table, columns, validator, userId }) {
  const method = request.method.toUpperCase();

  if (pathname === basePath && method === "GET") {
    const res = await env.DB.prepare(`SELECT * FROM ${table} ORDER BY display_order ASC, id ASC`).all();
    return jsonResponse({ items: res?.results || [] });
  }

  if (pathname === basePath && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);
    const { data, error } = validator(body);
    if (error) return errorResponse(error, 400);

    const placeholders = columns.map(() => "?").join(", ");
    const values = columns.map((c) => data[c]);
    const res = await env.DB.prepare(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`
    )
      .bind(...values)
      .run();

    await syncDraftSnapshot(env.DB, userId, true);
    const created = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
      .bind(res.meta?.last_row_id)
      .first();

    return jsonResponse({ item: created, publish_status: "draft" }, 201);
  }

  const idMatch = pathname.match(new RegExp(`^${basePath}/(\\d+)$`));
  if (!idMatch) return null;
  const id = Number(idMatch[1]);

  if (method === "PUT") {
    const existing = await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ?`).bind(id).first();
    if (!existing) return errorResponse(`${table} item not found.`, 404);

    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);
    const { data, error } = validator(body);
    if (error) return errorResponse(error, 400);

    const sets = columns.map((c) => `${c} = ?`).join(", ");
    const values = columns.map((c) => data[c]);
    await env.DB.prepare(
      `UPDATE ${table} SET ${sets}, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(...values, id)
      .run();

    await syncDraftSnapshot(env.DB, userId, true);
    const updated = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();

    return jsonResponse({ item: updated, publish_status: "draft" });
  }

  if (method === "DELETE") {
    const existing = await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ?`).bind(id).first();
    if (!existing) return errorResponse(`${table} item not found.`, 404);

    await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    await syncDraftSnapshot(env.DB, userId, true);

    return jsonResponse({ ok: true, deletedId: id, publish_status: "draft" });
  }

  return null;
}

export async function handleAdminRoutes(request, env, pathname) {
  if (!pathname.startsWith("/api/admin/")) return null;

  const auth = await requireAdmin(request, env);
  if (auth.error) return auth.error;
  const userId = auth.session.user.id;
  const method = request.method.toUpperCase();

  // Overview stats
  if (pathname === "/api/admin/dashboard" && method === "GET") {
    const [proj, skill, cert, edu, exp, mediaCnt, settings, latestVer] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM projects").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM skills").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM certificates").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM education").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM experience").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM media").first(),
      env.DB.prepare("SELECT publish_status, last_published_at, updated_at FROM site_settings WHERE id = 1").first(),
      env.DB.prepare("SELECT version_number, created_at FROM content_versions WHERE is_current = 1 ORDER BY id DESC LIMIT 1").first(),
    ]);

    return jsonResponse({
      counts: {
        projects: proj?.cnt || 0,
        skills: skill?.cnt || 0,
        certificates: cert?.cnt || 0,
        education: edu?.cnt || 0,
        experience: exp?.cnt || 0,
        media: mediaCnt?.cnt || 0,
      },
      publish_status: settings?.publish_status || "published",
      last_published_at: settings?.last_published_at || latestVer?.created_at || null,
      last_updated_at: settings?.updated_at || null,
      current_version: latestVer?.version_number || 1,
    });
  }

  // Full working content
  if (pathname === "/api/admin/content" && method === "GET") {
    const snapshot = await assembleWorkingSnapshot(env.DB);
    return jsonResponse(snapshot);
  }

  // Draft read
  if (pathname === "/api/admin/draft" && method === "GET") {
    const { snapshot, updated_at } = await getDraftSnapshot(env.DB);
    return jsonResponse({ ...snapshot, draft_updated_at: updated_at });
  }

  // Draft snapshot save
  if (pathname === "/api/admin/draft" && method === "PUT") {
    const snapshot = await syncDraftSnapshot(env.DB, userId, true);
    return jsonResponse({ ok: true, publish_status: "draft", snapshot });
  }

  // Publish draft -> new immutable version
  if (pathname === "/api/admin/publish" && method === "POST") {
    const body = (await readJsonBody(request)) || {};
    const summary = cleanStr(body.summary, 200) || "Published update";
    const result = await publishDraft(env.DB, userId, summary);
    return jsonResponse({
      ok: true,
      publish_status: "published",
      version_id: result.version_id,
      version_number: result.version_number,
      snapshot: result.snapshot,
    });
  }

  // Version history list
  if (pathname === "/api/admin/versions" && method === "GET") {
    const res = await env.DB.prepare(
      `SELECT v.id, v.version_number, v.summary, v.is_current, v.created_at, u.username AS published_by_name
       FROM content_versions v
       LEFT JOIN admin_users u ON u.id = v.published_by
       ORDER BY v.version_number DESC, v.id DESC`
    ).all();
    return jsonResponse({ versions: res?.results || [] });
  }

  // Version detail inspect
  const verMatch = pathname.match(/^\/api\/admin\/versions\/(\d+)$/);
  if (verMatch && method === "GET") {
    const ver = await env.DB.prepare(
      `SELECT v.*, u.username AS published_by_name
       FROM content_versions v
       LEFT JOIN admin_users u ON u.id = v.published_by
       WHERE v.id = ?`
    )
      .bind(Number(verMatch[1]))
      .first();
    if (!ver) return errorResponse("Version not found.", 404);
    return jsonResponse({
      version: {
        ...ver,
        snapshot: JSON.parse(ver.snapshot_json),
      },
    });
  }

  // Restore version into working draft (never deletes current published version)
  const restoreMatch = pathname.match(/^\/api\/admin\/restore\/(\d+)$/);
  if (restoreMatch && method === "POST") {
    const result = await restoreVersionToDraft(env.DB, Number(restoreMatch[1]), userId);
    if (!result) return errorResponse("Version not found.", 404);
    return jsonResponse({
      ok: true,
      publish_status: "draft",
      ...result,
    });
  }

  // Profile update
  if (pathname === "/api/admin/profile" && method === "PUT") {
    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);
    const { data, error } = validateProfileInput(body);
    if (error) return errorResponse(error, 400);

    await env.DB.prepare(
      `UPDATE profile SET
        name = ?, professional_title = ?, typing_titles_json = ?,
        description = ?, about = ?, profile_image_url = ?, resume_url = ?,
        email = ?, phone = ?, location = ?, updated_at = datetime('now')
       WHERE id = 1`
    )
      .bind(
        data.name,
        data.professional_title,
        data.typing_titles_json,
        data.description,
        data.about,
        data.profile_image_url,
        data.resume_url,
        data.email,
        data.phone,
        data.location
      )
      .run();

    const snapshot = await syncDraftSnapshot(env.DB, userId, true);
    return jsonResponse({ item: snapshot.profile, publish_status: "draft" });
  }

  // Site settings update
  if (pathname === "/api/admin/settings" && method === "PUT") {
    const body = await readJsonBody(request);
    if (!body) return errorResponse("Invalid JSON body.", 400);
    const { data, error } = validateSettingsInput(body);
    if (error) return errorResponse(error, 400);

    await env.DB.prepare(
      `UPDATE site_settings SET
        hero_greeting = ?, hero_cta_text = ?, about_heading = ?, contact_heading = ?,
        contact_email = ?, footer_text = ?, seo_title = ?, seo_description = ?,
        section_visibility_json = ?, updated_at = datetime('now')
       WHERE id = 1`
    )
      .bind(
        data.hero_greeting,
        data.hero_cta_text,
        data.about_heading,
        data.contact_heading,
        data.contact_email,
        data.footer_text,
        data.seo_title,
        data.seo_description,
        data.section_visibility_json
      )
      .run();

    const snapshot = await syncDraftSnapshot(env.DB, userId, true);
    return jsonResponse({ item: snapshot.settings, publish_status: "draft" });
  }

  // Table CRUD routes
  const crudConfigs = [
    {
      basePath: "/api/admin/education",
      table: "education",
      columns: ["institution", "degree", "department", "start_date", "end_date", "description", "display_order", "is_visible"],
      validator: validateEducationInput,
    },
    {
      basePath: "/api/admin/skills",
      table: "skills",
      columns: ["name", "category", "proficiency", "css_class", "display_order", "is_visible"],
      validator: validateSkillInput,
    },
    {
      basePath: "/api/admin/projects",
      table: "projects",
      columns: ["title", "description", "technologies", "image_url", "github_url", "live_url", "is_featured", "display_order", "is_visible"],
      validator: validateProjectInput,
    },
    {
      basePath: "/api/admin/certificates",
      table: "certificates",
      columns: ["name", "issuing_org", "issue_date", "credential_url", "file_url", "file_type", "display_order", "is_visible"],
      validator: validateCertificateInput,
    },
    {
      basePath: "/api/admin/experience",
      table: "experience",
      columns: ["company", "position", "start_date", "end_date", "description", "technologies", "display_order", "is_visible"],
      validator: validateExperienceInput,
    },
    {
      basePath: "/api/admin/social-links",
      table: "social_links",
      columns: ["platform", "url", "icon_class", "display_order", "is_visible"],
      validator: validateSocialLinkInput,
    },
  ];

  for (const cfg of crudConfigs) {
    if (pathname === cfg.basePath || pathname.startsWith(cfg.basePath + "/")) {
      const res = await handleTableCrud({ request, env, pathname, userId, ...cfg });
      if (res) return res;
    }
  }

  return null;
}
