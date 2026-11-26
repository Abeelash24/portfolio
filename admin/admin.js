/**
 * Portfolio CMS Admin Dashboard Controller
 */

const state = {
  user: null,
  csrfToken: "",
  activeSection: "overview",
  dashboard: null,
  content: null,
  media: [],
  versions: [],
  searchQuery: "",
};

const SECTION_TITLES = {
  overview: "Overview",
  profile: "Profile Management",
  education: "Education Management",
  skills: "Skills Management",
  projects: "Projects Management",
  certificates: "Certificates Management",
  experience: "Experience Management",
  social: "Social Links",
  media: "Media Library (R2)",
  versions: "Version History & Restore",
  settings: "Website Settings",
};

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showAlert(msg, type = "success") {
  const el = document.getElementById("globalAlert");
  el.textContent = msg;
  el.className = `alert alert-${type}`;
  clearTimeout(showAlert._timer);
  showAlert._timer = setTimeout(() => el.classList.add("hidden"), 5000);
}

async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD" && state.csrfToken) {
    headers.set("X-CSRF-Token", state.csrfToken);
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    window.location.href = "/admin/login";
    throw new Error("Session expired");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function openModal(html) {
  const backdrop = document.getElementById("modalBackdrop");
  document.getElementById("modalContent").innerHTML = html;
  backdrop.classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
}

document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});

function updateStatusBadge() {
  const badge = document.getElementById("publishStatusBadge");
  const status = state.dashboard?.publish_status || state.content?.settings?.publish_status || "published";
  if (status === "draft") {
    badge.className = "badge badge-draft";
    badge.textContent = "Unpublished Draft Changes";
  } else {
    badge.className = "badge badge-published";
    badge.textContent = `Published (v${state.dashboard?.current_version || 1})`;
  }
}

async function loadAllData() {
  const [me, dash, content, verRes] = await Promise.all([
    apiFetch("/api/auth/me"),
    apiFetch("/api/admin/dashboard"),
    apiFetch("/api/admin/content"),
    apiFetch("/api/admin/versions"),
  ]);
  state.user = me.user;
  state.csrfToken = me.csrfToken;
  state.dashboard = dash;
  state.content = content;
  state.versions = verRes.versions || [];
  document.getElementById("adminUserLabel").textContent = `${me.user.username} (${me.user.email})`;
  updateStatusBadge();
}

function renderOverview() {
  const c = state.dashboard.counts;
  return `
    <div class="stats-grid">
      <div class="card"><div class="stat-value">${c.projects}</div><div class="stat-label">Projects</div></div>
      <div class="card"><div class="stat-value">${c.skills}</div><div class="stat-label">Skills</div></div>
      <div class="card"><div class="stat-value">${c.certificates}</div><div class="stat-label">Certificates</div></div>
      <div class="card"><div class="stat-value">${c.education}</div><div class="stat-label">Education</div></div>
      <div class="card"><div class="stat-value">${c.experience}</div><div class="stat-label">Experience</div></div>
    </div>
    <div class="card stack">
      <div class="row space-between">
        <div>
          <h3>Publishing Status</h3>
          <p class="muted">Last published: ${esc(state.dashboard.last_published_at || "Not yet published")} · Last updated: ${esc(state.dashboard.last_updated_at || "N/A")}</p>
        </div>
        <div class="row">
          <a href="/preview" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">Open Live Draft Preview</a>
          <button type="button" class="btn btn-success" onclick="triggerPublish()">Publish Now</button>
        </div>
      </div>
      <p class="muted">Edits made in any section are saved as a private draft. Public visitors only see the published version until you click <strong>Publish Changes</strong>.</p>
    </div>
  `;
}

function renderProfile() {
  const p = state.content.profile || {};
  const typingStr = Array.isArray(p.typing_titles) ? p.typing_titles.join("\n") : "";
  return `
    <form id="profileForm" class="card stack">
      <div class="grid-2">
        <div class="field"><label>Full Name</label><input name="name" value="${esc(p.name)}" required></div>
        <div class="field"><label>Professional Title</label><input name="professional_title" value="${esc(p.professional_title)}" required></div>
      </div>
      <div class="field"><label>Typing Animation Titles (one per line)</label><textarea name="typing_titles" rows="4">${esc(typingStr)}</textarea></div>
      <div class="field"><label>Hero Description</label><textarea name="description" rows="3">${esc(p.description)}</textarea></div>
      <div class="field"><label>About Me Section</label><textarea name="about" rows="4">${esc(p.about)}</textarea></div>
      <div class="grid-2">
        <div class="field">
          <label for="profileImageUrl">Profile Image URL (Raw GitHub URL)</label>
          <input id="profileImageUrl" name="profile_image_url" type="url" placeholder="https://raw.githubusercontent.com/username/repo/main/profile.webp" value="${esc(p.profile_image_url)}">
        </div>
        <div class="field">
          <label for="resumeUrl">Resume PDF URL (Raw GitHub URL)</label>
          <input id="resumeUrl" name="resume_url" type="url" placeholder="https://raw.githubusercontent.com/username/repo/main/resume.pdf" value="${esc(p.resume_url)}">
        </div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Email</label><input name="email" type="email" value="${esc(p.email)}"></div>
        <div class="field"><label>Phone</label><input name="phone" value="${esc(p.phone)}"></div>
      </div>
      <div class="field"><label>Location</label><input name="location" value="${esc(p.location)}"></div>
      <div><button type="submit" class="btn btn-primary">Save Profile Draft</button></div>
    </form>
  `;
}

function renderCrudSection(type, items, columns, addLabel) {
  const q = state.searchQuery.toLowerCase();
  const filtered = q
    ? items.filter((it) => JSON.stringify(it).toLowerCase().includes(q))
    : items;

  const rowsHtml = filtered
    .map(
      (item) => `
      <tr>
        ${columns.map((col) => `<td>${col.render(item)}</td>`).join("")}
        <td><span class="badge ${item.is_visible ? "badge-published" : "badge-neutral"}">${item.is_visible ? "Visible" : "Hidden"}</span></td>
        <td>
          <div class="row">
            <button type="button" class="btn btn-ghost btn-sm" onclick="openEntityModal('${type}', ${item.id})">Edit</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="deleteEntity('${type}', ${item.id})">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join("");

  return `
    <div class="card stack">
      <div class="row space-between">
        <input type="search" id="tableSearch" placeholder="Search ${type}..." value="${esc(state.searchQuery)}" style="max-width:280px;">
        <button type="button" class="btn btn-primary" onclick="openEntityModal('${type}', null)">+ ${addLabel}</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              ${columns.map((c) => `<th>${c.label}</th>`).join("")}
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || `<tr><td colspan="${columns.length + 2}" class="muted">No items found.</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderMedia() {
  const cards = state.media
    .map((m) => {
      const isPdf = m.mime_type === "application/pdf";
      return `
        <div class="media-card">
          ${isPdf ? `<div class="pdf-box">PDF</div>` : `<img class="media-thumb" src="${esc(m.public_url)}" alt="${esc(m.original_name)}">`}
          <div>
            <strong style="font-size:0.85rem;word-break:break-all;">${esc(m.original_name)}</strong>
            <div class="muted">${esc(m.category)} · ${Math.round(m.size_bytes / 1024)} KB</div>
          </div>
          <div class="row">
            <button type="button" class="btn btn-ghost btn-sm" onclick="navigator.clipboard?.writeText('${esc(m.public_url)}'); showAlert('Copied URL');">Copy URL</button>
            <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
              Replace
              <input type="file" class="hidden" accept=".jpg,.jpeg,.png,.webp,.pdf" onchange="handleReplaceMedia(event, ${m.id}, '${esc(m.category)}')">
            </label>
            <button type="button" class="btn btn-danger btn-sm" onclick="deleteMedia(${m.id})">Delete</button>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div class="stack">
      <form id="mediaUploadForm" class="card row space-between">
        <div class="row">
          <select id="mediaCategory" style="width:160px;">
            <option value="profile">Profile</option>
            <option value="projects">Projects</option>
            <option value="certificates">Certificates</option>
            <option value="resume">Resume</option>
            <option value="general">General</option>
          </select>
          <input id="mediaFileInput" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" required style="max-width:280px;">
        </div>
        <button type="submit" class="btn btn-primary">Upload to R2</button>
      </form>
      <div class="media-grid">${cards || `<div class="card muted">No files uploaded to R2 yet.</div>`}</div>
    </div>
  `;
}

function renderVersions() {
  const rows = state.versions
    .map(
      (v) => `
      <tr>
        <td><strong>v${v.version_number}</strong> ${v.is_current ? '<span class="badge badge-published">Current Live</span>' : ""}</td>
        <td>${esc(v.summary)}</td>
        <td>${esc(v.published_by_name || "System")}</td>
        <td>${esc(v.created_at)}</td>
        <td>
          <div class="row">
            <button type="button" class="btn btn-ghost btn-sm" onclick="inspectVersion(${v.id})">Inspect</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="restoreVersion(${v.id}, ${v.version_number})">Restore to Draft</button>
          </div>
        </td>
      </tr>`
    )
    .join("");

  return `
    <div class="card stack">
      <p class="muted">Every Publish creates an immutable snapshot. Restoring an older version loads it into your Draft without deleting the current live version.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Version</th><th>Summary</th><th>Published By</th><th>Date & Time</th><th>Actions</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5" class="muted">No versions recorded yet.</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderSettings() {
  const s = state.content.settings || {};
  const vis = s.section_visibility || {};
  const visChecks = ["about", "education", "skills", "stats", "projects", "certificates", "experience", "contact"]
    .map(
      (key) => `
      <label class="row" style="gap:0.4rem;cursor:pointer;">
        <input type="checkbox" name="vis_${key}" ${vis[key] !== false ? "checked" : ""} style="width:auto;">
        <span style="text-transform:capitalize;">${key}</span>
      </label>`
    )
    .join("");

  return `
    <form id="settingsForm" class="card stack">
      <div class="grid-2">
        <div class="field"><label>Hero Greeting</label><input name="hero_greeting" value="${esc(s.hero_greeting)}"></div>
        <div class="field"><label>Hero CTA Button Text</label><input name="hero_cta_text" value="${esc(s.hero_cta_text)}"></div>
        <div class="field"><label>About Heading</label><input name="about_heading" value="${esc(s.about_heading)}"></div>
        <div class="field"><label>Contact Heading</label><input name="contact_heading" value="${esc(s.contact_heading)}"></div>
        <div class="field"><label>Contact Email</label><input name="contact_email" type="email" value="${esc(s.contact_email)}"></div>
        <div class="field"><label>Footer Text</label><input name="footer_text" value="${esc(s.footer_text)}"></div>
      </div>
      <div class="field"><label>SEO Title</label><input name="seo_title" value="${esc(s.seo_title)}"></div>
      <div class="field"><label>SEO Meta Description</label><textarea name="seo_description" rows="2">${esc(s.seo_description)}</textarea></div>
      <div class="field">
        <label>Visible Public Sections</label>
        <div class="row" style="gap:1.25rem;padding-top:0.3rem;">${visChecks}</div>
      </div>
      <div><button type="submit" class="btn btn-primary">Save Settings Draft</button></div>
    </form>
  `;
}

function renderActiveSection() {
  document.getElementById("sectionHeading").textContent = SECTION_TITLES[state.activeSection] || "Dashboard";
  const root = document.getElementById("sectionRoot");

  if (state.activeSection === "overview") {
    root.innerHTML = renderOverview();
  } else if (state.activeSection === "profile") {
    root.innerHTML = renderProfile();
    document.getElementById("profileForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const els = e.target.elements;
      const body = {
        name: els.name.value.trim(),
        professional_title: els.professional_title.value.trim(),
        typing_titles: els.typing_titles.value.split("\n").map((s) => s.trim()).filter(Boolean),
        description: els.description.value.trim(),
        about: els.about.value.trim(),
        profile_image_url: document.getElementById("profileImageUrl").value.trim(),
        resume_url: document.getElementById("resumeUrl").value.trim(),
        email: els.email.value.trim(),
        phone: els.phone.value.trim(),
        location: els.location.value.trim(),
      };
      try {
        await apiFetch("/api/admin/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        await loadAllData();
        showAlert("Profile saved to draft.");
      } catch (err) {
        showAlert(err.message, "error");
      }
    });
  } else if (state.activeSection === "education") {
    root.innerHTML = renderCrudSection(
      "education",
      state.content.education,
      [
        { label: "Degree", render: (i) => `<strong>${esc(i.degree)}</strong>` },
        { label: "Institution", render: (i) => esc(i.institution) },
        { label: "Dates", render: (i) => `${esc(i.start_date)} – ${esc(i.end_date)}` },
        { label: "Order", render: (i) => esc(i.display_order) },
      ],
      "Add Education"
    );
  } else if (state.activeSection === "skills") {
    root.innerHTML = renderCrudSection(
      "skills",
      state.content.skills,
      [
        { label: "Skill", render: (i) => `<strong>${esc(i.name)}</strong>` },
        { label: "Category", render: (i) => esc(i.category) },
        { label: "Proficiency", render: (i) => `${esc(i.proficiency)}%` },
        { label: "Order", render: (i) => esc(i.display_order) },
      ],
      "Add Skill"
    );
  } else if (state.activeSection === "projects") {
    root.innerHTML = renderCrudSection(
      "projects",
      state.content.projects,
      [
        { label: "Title", render: (i) => `<strong>${esc(i.title)}</strong>${i.is_featured ? ' <span class="badge badge-draft">Featured</span>' : ""}` },
        { label: "Technologies", render: (i) => esc(i.technologies) },
        { label: "Live URL", render: (i) => esc(i.live_url || "—") },
        { label: "Order", render: (i) => esc(i.display_order) },
      ],
      "Add Project"
    );
  } else if (state.activeSection === "certificates") {
    root.innerHTML = renderCrudSection(
      "certificates",
      state.content.certificates,
      [
        { label: "Name", render: (i) => `<strong>${esc(i.name)}</strong>` },
        { label: "Issuer", render: (i) => esc(i.issuing_org || "—") },
        { label: "File", render: (i) => esc(i.file_url) },
        { label: "Order", render: (i) => esc(i.display_order) },
      ],
      "Add Certificate"
    );
  } else if (state.activeSection === "experience") {
    root.innerHTML = renderCrudSection(
      "experience",
      state.content.experience,
      [
        { label: "Position", render: (i) => `<strong>${esc(i.position)}</strong>` },
        { label: "Company", render: (i) => esc(i.company) },
        { label: "Dates", render: (i) => `${esc(i.start_date)} – ${esc(i.end_date)}` },
        { label: "Order", render: (i) => esc(i.display_order) },
      ],
      "Add Experience"
    );
  } else if (state.activeSection === "social") {
    root.innerHTML = renderCrudSection(
      "social-links",
      state.content.social_links,
      [
        { label: "Platform", render: (i) => `<strong>${esc(i.platform)}</strong>` },
        { label: "URL", render: (i) => esc(i.url || "—") },
        { label: "Icon", render: (i) => `<code>${esc(i.icon_class)}</code>` },
        { label: "Order", render: (i) => esc(i.display_order) },
      ],
      "Add Social Link"
    );
  } else if (state.activeSection === "media") {
    root.innerHTML = renderMedia();
    document.getElementById("mediaUploadForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const file = document.getElementById("mediaFileInput").files?.[0];
      const category = document.getElementById("mediaCategory").value;
      if (!file) return;
      try {
        await uploadMediaFile(file, category);
        renderActiveSection();
        showAlert("Uploaded to R2 successfully.");
      } catch (err) {
        showAlert(err.message, "error");
      }
    });
  } else if (state.activeSection === "versions") {
    root.innerHTML = renderVersions();
  } else if (state.activeSection === "settings") {
    root.innerHTML = renderSettings();
    document.getElementById("settingsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const body = Object.fromEntries(fd.entries());
      const vis = {};
      for (const k of ["about", "education", "skills", "stats", "projects", "certificates", "experience", "contact"]) {
        vis[k] = fd.has(`vis_${k}`);
        delete body[`vis_${k}`];
      }
      body.section_visibility = vis;
      try {
        await apiFetch("/api/admin/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        await loadAllData();
        showAlert("Settings saved to draft.");
      } catch (err) {
        showAlert(err.message, "error");
      }
    });
  }

  const searchEl = document.getElementById("tableSearch");
  if (searchEl) {
    searchEl.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderActiveSection();
    });
  }
}

window.openEntityModal = function (type, id) {
  const listMap = {
    education: state.content.education,
    skills: state.content.skills,
    projects: state.content.projects,
    certificates: state.content.certificates,
    experience: state.content.experience,
    "social-links": state.content.social_links,
  };
  const item = id ? (listMap[type] || []).find((x) => x.id === id) || {} : {};
  const isEdit = Boolean(id);

  let fieldsHtml = "";
  if (type === "education") {
    fieldsHtml = `
      <div class="field"><label>Institution</label><input name="institution" value="${esc(item.institution)}" required></div>
      <div class="grid-2">
        <div class="field"><label>Degree</label><input name="degree" value="${esc(item.degree)}" required></div>
        <div class="field"><label>Department</label><input name="department" value="${esc(item.department)}"></div>
        <div class="field"><label>Start Date</label><input name="start_date" value="${esc(item.start_date)}"></div>
        <div class="field"><label>End Date</label><input name="end_date" value="${esc(item.end_date)}"></div>
      </div>
      <div class="field"><label>Description</label><textarea name="description" rows="3">${esc(item.description)}</textarea></div>
    `;
  } else if (type === "skills") {
    fieldsHtml = `
      <div class="grid-2">
        <div class="field"><label>Skill Name</label><input name="name" value="${esc(item.name)}" required></div>
        <div class="field"><label>Category</label><input name="category" value="${esc(item.category || "Technical")}"></div>
        <div class="field"><label>Proficiency (0-100)</label><input name="proficiency" type="number" min="0" max="100" value="${esc(item.proficiency ?? 85)}"></div>
        <div class="field"><label>Bar Style Class</label>
          <select name="css_class">
            ${["html", "css", "js", "py"].map((c) => `<option value="${c}" ${item.css_class === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
        </div>
      </div>
    `;
  } else if (type === "projects") {
    fieldsHtml = `
      <div class="field"><label>Project Title</label><input name="title" value="${esc(item.title)}" required></div>
      <div class="field"><label>Description</label><textarea name="description" rows="3" required>${esc(item.description)}</textarea></div>
      <div class="field"><label>Technologies</label><input name="technologies" value="${esc(item.technologies)}"></div>
      <div class="field">
        <label for="projectImageUrl">Project Image URL (Raw GitHub URL)</label>
        <input id="projectImageUrl" name="image_url" type="url" placeholder="https://raw.githubusercontent.com/username/repo/main/project.png" value="${esc(item.image_url)}">
      </div>
      <div class="grid-2">
        <div class="field"><label>GitHub URL</label><input name="github_url" value="${esc(item.github_url)}"></div>
        <div class="field"><label>Live Demo URL</label><input name="live_url" value="${esc(item.live_url)}"></div>
      </div>
      <label class="row" style="gap:0.4rem;"><input type="checkbox" name="is_featured" ${item.is_featured ? "checked" : ""} style="width:auto;"> Featured Project</label>
    `;
  } else if (type === "certificates") {
    fieldsHtml = `
      <div class="field"><label>Certificate Name</label><input name="name" value="${esc(item.name)}" required></div>
      <div class="grid-2">
        <div class="field"><label>Issuing Organization</label><input name="issuing_org" value="${esc(item.issuing_org)}"></div>
        <div class="field"><label>Issue Date</label><input name="issue_date" value="${esc(item.issue_date)}"></div>
      </div>
      <div class="field"><label>Credential URL</label><input name="credential_url" value="${esc(item.credential_url)}"></div>
      <div class="field">
        <label for="certificateFileUrl">Certificate Image / PDF URL (Raw GitHub URL)</label>
        <input id="certificateFileUrl" name="file_url" type="url" placeholder="https://raw.githubusercontent.com/username/repo/main/certificate.jpeg" value="${esc(item.file_url)}" required>
      </div>
    `;
  } else if (type === "experience") {
    fieldsHtml = `
      <div class="grid-2">
        <div class="field"><label>Company</label><input name="company" value="${esc(item.company)}" required></div>
        <div class="field"><label>Position</label><input name="position" value="${esc(item.position)}" required></div>
        <div class="field"><label>Start Date</label><input name="start_date" value="${esc(item.start_date)}"></div>
        <div class="field"><label>End Date</label><input name="end_date" value="${esc(item.end_date)}"></div>
      </div>
      <div class="field"><label>Description</label><textarea name="description" rows="3">${esc(item.description)}</textarea></div>
      <div class="field"><label>Technologies</label><input name="technologies" value="${esc(item.technologies)}"></div>
    `;
  } else if (type === "social-links") {
    fieldsHtml = `
      <div class="grid-2">
        <div class="field"><label>Platform</label><input name="platform" value="${esc(item.platform)}" required></div>
        <div class="field"><label>Font Awesome Icon Class</label><input name="icon_class" value="${esc(item.icon_class || "fab fa-github")}"></div>
      </div>
      <div class="field"><label>Profile URL</label><input name="url" value="${esc(item.url)}"></div>
    `;
  }

  openModal(`
    <form id="entityModalForm" class="stack">
      <div class="row space-between">
        <h3>${isEdit ? "Edit" : "Add"} ${esc(type)}</h3>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal()">Close</button>
      </div>
      ${fieldsHtml}
      <div class="grid-2">
        <div class="field"><label>Display Order</label><input name="display_order" type="number" value="${esc(item.display_order ?? 0)}"></div>
        <label class="row" style="gap:0.4rem;align-self:end;padding-bottom:0.6rem;">
          <input type="checkbox" name="is_visible" ${item.is_visible !== 0 ? "checked" : ""} style="width:auto;"> Visible on Public Site
        </label>
      </div>
      <div class="row space-between">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Update Draft" : "Create"}</button>
      </div>
    </form>
  `);

  document.getElementById("entityModalForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {};
    for (const el of e.target.elements) {
      if (!el.name) continue;
      if (el.type === "checkbox") {
        body[el.name] = el.checked;
      } else {
        body[el.name] = el.value.trim();
      }
    }

    try {
      const url = isEdit ? `/api/admin/${type}/${id}` : `/api/admin/${type}`;
      await apiFetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      closeModal();
      await loadAllData();
      renderActiveSection();
      showAlert(`Saved ${type} to draft.`);
    } catch (err) {
      showAlert(err.message, "error");
    }
  });
};

window.deleteEntity = async function (type, id) {
  if (!confirm(`Delete this ${type} item? This will update your draft.`)) return;
  try {
    await apiFetch(`/api/admin/${type}/${id}`, { method: "DELETE" });
    await loadAllData();
    renderActiveSection();
    showAlert(`Deleted ${type} item.`);
  } catch (err) {
    showAlert(err.message, "error");
  }
};

window.handleReplaceMedia = async function (e, id, category) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    await uploadMediaFile(file, category, id);
    renderActiveSection();
    showAlert("Media file replaced.");
  } catch (err) {
    showAlert(err.message, "error");
  }
};

window.deleteMedia = async function (id) {
  if (!confirm("Permanently delete this file from R2 and D1?")) return;
  try {
    await apiFetch(`/api/admin/media/${id}`, { method: "DELETE" });
    await loadAllData();
    renderActiveSection();
    showAlert("Media deleted.");
  } catch (err) {
    showAlert(err.message, "error");
  }
};

window.triggerPublish = function () {
  openModal(`
    <form id="publishForm" class="stack">
      <div class="row space-between">
        <h3>Publish Draft to Live Website</h3>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal()">Close</button>
      </div>
      <p class="muted">A new immutable version snapshot will be created before updating the public portfolio.</p>
      <div class="field">
        <label>Version Summary (optional)</label>
        <input name="summary" placeholder="e.g., Updated projects and resume">
      </div>
      <div class="row space-between">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-success">Confirm Publish</button>
      </div>
    </form>
  `);
  document.getElementById("publishForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const summary = new FormData(e.target).get("summary") || "Published update";
    try {
      const res = await apiFetch("/api/admin/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      closeModal();
      await loadAllData();
      renderActiveSection();
      showAlert(`Published version v${res.version_number} to live site.`);
    } catch (err) {
      showAlert(err.message, "error");
    }
  });
};

window.inspectVersion = async function (id) {
  try {
    const data = await apiFetch(`/api/admin/versions/${id}`);
    openModal(`
      <div class="stack">
        <div class="row space-between">
          <h3>Inspect Version v${data.version.version_number}</h3>
          <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal()">Close</button>
        </div>
        <p class="muted">${esc(data.version.summary)} · ${esc(data.version.created_at)}</p>
        <pre style="background:var(--bg);padding:1rem;border-radius:8px;overflow:auto;max-height:55vh;font-size:0.78rem;">${esc(JSON.stringify(data.version.snapshot, null, 2))}</pre>
      </div>
    `);
  } catch (err) {
    showAlert(err.message, "error");
  }
};

window.restoreVersion = async function (id, num) {
  if (!confirm(`Restore version v${num} into your Draft? The current published version will NOT be deleted.`)) return;
  try {
    await apiFetch(`/api/admin/restore/${id}`, { method: "POST" });
    await loadAllData();
    renderActiveSection();
    showAlert(`Restored v${num} into Draft. Preview and click Publish when ready.`);
  } catch (err) {
    showAlert(err.message, "error");
  }
};

window.closeModal = closeModal;
window.showAlert = showAlert;

document.getElementById("publishBtn").addEventListener("click", window.triggerPublish);

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.href = "/admin/login";
});

document.getElementById("mobileMenuBtn").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

document.getElementById("navList").addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-item");
  if (!btn) return;
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.activeSection = btn.dataset.section;
  state.searchQuery = "";
  document.getElementById("sidebar").classList.remove("open");
  renderActiveSection();
});

loadAllData()
  .then(renderActiveSection)
  .catch((err) => {
    document.getElementById("sectionRoot").innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
  });
