/**
 * Portfolio CMS service:
 * - Assembles working draft from D1 tables
 * - Maintains portfolio_drafts snapshot
 * - Serves ONLY published snapshot from content_versions to public visitors
 * - Publishes new versions and restores historical versions without deleting current published version
 */

export async function assembleWorkingSnapshot(db) {
  const [
    profileRow,
    educationRes,
    skillsRes,
    projectsRes,
    certificatesRes,
    experienceRes,
    socialRes,
    settingsRow,
  ] = await Promise.all([
    db.prepare("SELECT * FROM profile WHERE id = 1").first(),
    db.prepare("SELECT * FROM education ORDER BY display_order ASC, id ASC").all(),
    db.prepare("SELECT * FROM skills ORDER BY display_order ASC, id ASC").all(),
    db.prepare("SELECT * FROM projects ORDER BY display_order ASC, id ASC").all(),
    db.prepare("SELECT * FROM certificates ORDER BY display_order ASC, id ASC").all(),
    db.prepare("SELECT * FROM experience ORDER BY display_order ASC, id ASC").all(),
    db.prepare("SELECT * FROM social_links ORDER BY display_order ASC, id ASC").all(),
    db.prepare("SELECT * FROM site_settings WHERE id = 1").first(),
  ]);

  let typingTitles = [];
  if (profileRow?.typing_titles_json) {
    try {
      typingTitles = JSON.parse(profileRow.typing_titles_json);
    } catch {
      typingTitles = [];
    }
  }

  let sectionVisibility = {
    about: true,
    education: true,
    skills: true,
    stats: true,
    projects: true,
    certificates: true,
    experience: true,
    contact: true,
  };
  if (settingsRow?.section_visibility_json) {
    try {
      sectionVisibility = { ...sectionVisibility, ...JSON.parse(settingsRow.section_visibility_json) };
    } catch {
      // keep defaults
    }
  }

  return {
    profile: profileRow
      ? { ...profileRow, typing_titles: typingTitles }
      : null,
    education: educationRes?.results || [],
    skills: skillsRes?.results || [],
    projects: projectsRes?.results || [],
    certificates: certificatesRes?.results || [],
    experience: experienceRes?.results || [],
    social_links: socialRes?.results || [],
    settings: settingsRow
      ? { ...settingsRow, section_visibility: sectionVisibility }
      : null,
  };
}

export async function syncDraftSnapshot(db, userId = null, markDraft = true) {
  if (markDraft) {
    await db
      .prepare("UPDATE site_settings SET publish_status = 'draft', updated_at = datetime('now') WHERE id = 1")
      .run();
  }
  const snapshot = await assembleWorkingSnapshot(db);
  const json = JSON.stringify(snapshot);
  await db
    .prepare(
      `INSERT INTO portfolio_drafts (id, snapshot_json, updated_by, updated_at)
       VALUES (1, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         snapshot_json = excluded.snapshot_json,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`
    )
    .bind(json, userId)
    .run();
  return snapshot;
}

export async function getDraftSnapshot(db) {
  const row = await db.prepare("SELECT snapshot_json, updated_at FROM portfolio_drafts WHERE id = 1").first();
  if (row?.snapshot_json) {
    try {
      return { snapshot: JSON.parse(row.snapshot_json), updated_at: row.updated_at };
    } catch {
      // fall through to reassemble
    }
  }
  const snapshot = await syncDraftSnapshot(db, null, false);
  return { snapshot, updated_at: new Date().toISOString() };
}

export async function getPublishedSnapshot(db) {
  const current = await db
    .prepare("SELECT id, version_number, snapshot_json, created_at FROM content_versions WHERE is_current = 1 ORDER BY id DESC LIMIT 1")
    .first();

  if (current?.snapshot_json) {
    try {
      const parsed = JSON.parse(current.snapshot_json);
      return {
        version_number: current.version_number,
        published_at: current.created_at,
        ...filterPublicSnapshot(parsed),
      };
    } catch {
      // fall through
    }
  }

  // Bootstrap initial v1 published snapshot from seeded tables if none exists yet
  const snapshot = await assembleWorkingSnapshot(db);
  await db
    .prepare(
      `INSERT INTO content_versions (version_number, snapshot_json, summary, is_current, published_by)
       VALUES (1, ?, 'Initial seeded portfolio', 1, NULL)`
    )
    .bind(JSON.stringify(snapshot))
    .run();

  return {
    version_number: 1,
    published_at: new Date().toISOString(),
    ...filterPublicSnapshot(snapshot),
  };
}

export function filterPublicSnapshot(snapshot) {
  const vis = (arr) => (Array.isArray(arr) ? arr.filter((item) => item.is_visible !== 0) : []);
  return {
    profile: snapshot.profile,
    education: vis(snapshot.education),
    skills: vis(snapshot.skills),
    projects: vis(snapshot.projects),
    certificates: vis(snapshot.certificates),
    experience: vis(snapshot.experience),
    social_links: vis(snapshot.social_links),
    settings: snapshot.settings,
  };
}

export async function publishDraft(db, userId, summary = "Published update") {
  // Ensure we capture the current working state
  const snapshot = await syncDraftSnapshot(db, userId, false);
  const maxRow = await db.prepare("SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM content_versions").first();
  const nextVersion = (maxRow?.max_ver || 0) + 1;

  // Mark previous current version as historical (never deleted)
  await db.prepare("UPDATE content_versions SET is_current = 0 WHERE is_current = 1").run();

  await db
    .prepare("UPDATE site_settings SET publish_status = 'published', last_published_at = datetime('now'), updated_at = datetime('now') WHERE id = 1")
    .run();

  // Re-assemble so settings.publish_status in snapshot reflects published
  const publishedSnapshot = await assembleWorkingSnapshot(db);
  const json = JSON.stringify(publishedSnapshot);

  await db
    .prepare(
      `INSERT INTO portfolio_drafts (id, snapshot_json, updated_by, updated_at)
       VALUES (1, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET snapshot_json = excluded.snapshot_json, updated_by = excluded.updated_by, updated_at = datetime('now')`
    )
    .bind(json, userId)
    .run();

  const insertRes = await db
    .prepare(
      `INSERT INTO content_versions (version_number, snapshot_json, summary, is_current, published_by)
       VALUES (?, ?, ?, 1, ?)`
    )
    .bind(nextVersion, json, summary || `Version ${nextVersion}`, userId)
    .run();

  return {
    version_id: insertRes.meta?.last_row_id,
    version_number: nextVersion,
    snapshot: publishedSnapshot,
  };
}

export async function restoreVersionToDraft(db, versionId, userId) {
  const ver = await db
    .prepare("SELECT id, version_number, snapshot_json, created_at FROM content_versions WHERE id = ?")
    .bind(versionId)
    .first();

  if (!ver) return null;

  const snap = JSON.parse(ver.snapshot_json);

  // Restore structured tables from snapshot WITHOUT deleting any content_versions rows
  if (snap.profile) {
    const p = snap.profile;
    const typingJson = Array.isArray(p.typing_titles)
      ? JSON.stringify(p.typing_titles)
      : p.typing_titles_json || "[]";
    await db
      .prepare(
        `UPDATE profile SET
          name = ?, professional_title = ?, typing_titles_json = ?,
          description = ?, about = ?, profile_image_url = ?, resume_url = ?,
          email = ?, phone = ?, location = ?, updated_at = datetime('now')
         WHERE id = 1`
      )
      .bind(
        p.name || "",
        p.professional_title || "",
        typingJson,
        p.description || "",
        p.about || "",
        p.profile_image_url || "OIP (2).webp",
        p.resume_url || "Abeelash R (1).pdf",
        p.email || "",
        p.phone || "",
        p.location || ""
      )
      .run();
  }

  // Replace list tables cleanly
  await db.prepare("DELETE FROM education").run();
  for (const row of snap.education || []) {
    await db
      .prepare(
        `INSERT INTO education (institution, degree, department, start_date, end_date, description, display_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        row.institution || "",
        row.degree || "",
        row.department || "",
        row.start_date || "",
        row.end_date || "",
        row.description || "",
        row.display_order ?? 0,
        row.is_visible ?? 1
      )
      .run();
  }

  await db.prepare("DELETE FROM skills").run();
  for (const row of snap.skills || []) {
    await db
      .prepare(
        `INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(
        row.name || "",
        row.category || "Technical",
        row.proficiency ?? 80,
        row.css_class || "html",
        row.display_order ?? 0,
        row.is_visible ?? 1
      )
      .run();
  }

  await db.prepare("DELETE FROM projects").run();
  for (const row of snap.projects || []) {
    await db
      .prepare(
        `INSERT INTO projects (title, description, technologies, image_url, github_url, live_url, is_featured, display_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        row.title || "",
        row.description || "",
        row.technologies || "",
        row.image_url || "",
        row.github_url || "",
        row.live_url || "",
        row.is_featured ?? 0,
        row.display_order ?? 0,
        row.is_visible ?? 1
      )
      .run();
  }

  await db.prepare("DELETE FROM certificates").run();
  for (const row of snap.certificates || []) {
    await db
      .prepare(
        `INSERT INTO certificates (name, issuing_org, issue_date, credential_url, file_url, file_type, display_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        row.name || "",
        row.issuing_org || "",
        row.issue_date || "",
        row.credential_url || "",
        row.file_url || "",
        row.file_type || "image",
        row.display_order ?? 0,
        row.is_visible ?? 1
      )
      .run();
  }

  await db.prepare("DELETE FROM experience").run();
  for (const row of snap.experience || []) {
    await db
      .prepare(
        `INSERT INTO experience (company, position, start_date, end_date, description, technologies, display_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        row.company || "",
        row.position || "",
        row.start_date || "",
        row.end_date || "",
        row.description || "",
        row.technologies || "",
        row.display_order ?? 0,
        row.is_visible ?? 1
      )
      .run();
  }

  await db.prepare("DELETE FROM social_links").run();
  for (const row of snap.social_links || []) {
    await db
      .prepare(
        `INSERT INTO social_links (platform, url, icon_class, display_order, is_visible)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(
        row.platform || "",
        row.url || "",
        row.icon_class || "fas fa-link",
        row.display_order ?? 0,
        row.is_visible ?? 1
      )
      .run();
  }

  if (snap.settings) {
    const s = snap.settings;
    const visJson = s.section_visibility
      ? JSON.stringify(s.section_visibility)
      : s.section_visibility_json || "{}";
    await db
      .prepare(
        `UPDATE site_settings SET
          hero_greeting = ?, hero_cta_text = ?, about_heading = ?, contact_heading = ?,
          contact_email = ?, footer_text = ?, seo_title = ?, seo_description = ?,
          section_visibility_json = ?, publish_status = 'draft', updated_at = datetime('now')
         WHERE id = 1`
      )
      .bind(
        s.hero_greeting || "Hello, I'm",
        s.hero_cta_text || "Download Resume",
        s.about_heading || "About Me",
        s.contact_heading || "Contact Me",
        s.contact_email || "",
        s.footer_text || "",
        s.seo_title || "Abeelash R Portfolio",
        s.seo_description || "",
        visJson
      )
      .run();
  }

  const restoredDraft = await syncDraftSnapshot(db, userId, true);
  return {
    restored_from_version: ver.version_number,
    snapshot: restoredDraft,
  };
}
