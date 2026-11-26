/**
 * Shared input validation & sanitization helpers.
 */

export function cleanStr(value, maxLen = 2000) {
  if (value === undefined || value === null) return "";
  return String(value).trim().slice(0, maxLen);
}

export function cleanInt(value, fallback = 0, min = -10000, max = 100000) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function cleanBoolInt(value, fallback = 1) {
  if (value === undefined || value === null) return fallback;
  return value === true || value === 1 || value === "1" || value === "true" ? 1 : 0;
}

export function isValidUrlOrRelative(value) {
  if (!value) return true;
  const s = String(value).trim();
  if (s === "#" || s.startsWith("/")) return true;
  if (/^[a-zA-Z0-9._\-\/()% ]+\.(png|jpe?g|webp|pdf|html)$/i.test(s)) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

export function validateProfileInput(body) {
  const name = cleanStr(body.name, 120);
  const professional_title = cleanStr(body.professional_title, 160);
  const description = cleanStr(body.description, 2000);
  const about = cleanStr(body.about, 4000);
  if (!name) return { error: "Name is required." };
  if (!professional_title) return { error: "Professional title is required." };

  let typingTitles = [];
  if (Array.isArray(body.typing_titles)) {
    typingTitles = body.typing_titles.map((t) => cleanStr(t, 100)).filter(Boolean).slice(0, 12);
  } else if (typeof body.typing_titles_json === "string") {
    try {
      const parsed = JSON.parse(body.typing_titles_json);
      if (Array.isArray(parsed)) {
        typingTitles = parsed.map((t) => cleanStr(t, 100)).filter(Boolean).slice(0, 12);
      }
    } catch {
      typingTitles = [];
    }
  }
  if (typingTitles.length === 0) typingTitles = [professional_title];

  const profile_image_url = cleanStr(body.profile_image_url, 500);
  const resume_url = cleanStr(body.resume_url, 500);
  if (!isValidUrlOrRelative(profile_image_url) || !isValidUrlOrRelative(resume_url)) {
    return { error: "Invalid profile image or resume URL." };
  }

  const email = cleanStr(body.email, 160);
  if (email && !validateEmail(email)) return { error: "Invalid email format." };

  return {
    data: {
      name,
      professional_title,
      typing_titles_json: JSON.stringify(typingTitles),
      description,
      about,
      profile_image_url: profile_image_url || "OIP (2).webp",
      resume_url: resume_url || "Abeelash R (1).pdf",
      email,
      phone: cleanStr(body.phone, 40),
      location: cleanStr(body.location, 120),
    },
  };
}

export function validateEducationInput(body) {
  const institution = cleanStr(body.institution, 180);
  const degree = cleanStr(body.degree, 180);
  if (!institution || !degree) {
    return { error: "Institution and degree are required." };
  }
  return {
    data: {
      institution,
      degree,
      department: cleanStr(body.department, 180),
      start_date: cleanStr(body.start_date, 40),
      end_date: cleanStr(body.end_date, 40),
      description: cleanStr(body.description, 1500),
      display_order: cleanInt(body.display_order, 0),
      is_visible: cleanBoolInt(body.is_visible, 1),
    },
  };
}

export function validateSkillInput(body) {
  const name = cleanStr(body.name, 100);
  if (!name) return { error: "Skill name is required." };
  const proficiency = cleanInt(body.proficiency, 80, 0, 100);
  const allowedClasses = new Set(["html", "css", "js", "py"]);
  const css_class = allowedClasses.has(body.css_class) ? body.css_class : "html";
  return {
    data: {
      name,
      category: cleanStr(body.category, 80) || "Technical",
      proficiency,
      css_class,
      display_order: cleanInt(body.display_order, 0),
      is_visible: cleanBoolInt(body.is_visible, 1),
    },
  };
}

export function validateProjectInput(body) {
  const title = cleanStr(body.title, 160);
  const description = cleanStr(body.description, 2500);
  if (!title || !description) {
    return { error: "Project title and description are required." };
  }
  const image_url = cleanStr(body.image_url, 500);
  const github_url = cleanStr(body.github_url, 500);
  const live_url = cleanStr(body.live_url, 500);
  if (
    !isValidUrlOrRelative(image_url) ||
    !isValidUrlOrRelative(github_url) ||
    !isValidUrlOrRelative(live_url)
  ) {
    return { error: "Invalid project URL." };
  }
  return {
    data: {
      title,
      description,
      technologies: cleanStr(body.technologies, 400),
      image_url,
      github_url,
      live_url,
      is_featured: cleanBoolInt(body.is_featured, 0),
      display_order: cleanInt(body.display_order, 0),
      is_visible: cleanBoolInt(body.is_visible, 1),
    },
  };
}

export function validateCertificateInput(body) {
  const name = cleanStr(body.name, 180);
  const file_url = cleanStr(body.file_url, 500);
  if (!name || !file_url) {
    return { error: "Certificate name and file URL are required." };
  }
  const credential_url = cleanStr(body.credential_url, 500);
  if (!isValidUrlOrRelative(file_url) || !isValidUrlOrRelative(credential_url)) {
    return { error: "Invalid certificate URL." };
  }
  const file_type = body.file_type === "pdf" || file_url.toLowerCase().endsWith(".pdf") ? "pdf" : "image";
  return {
    data: {
      name,
      issuing_org: cleanStr(body.issuing_org, 160),
      issue_date: cleanStr(body.issue_date, 40),
      credential_url,
      file_url,
      file_type,
      display_order: cleanInt(body.display_order, 0),
      is_visible: cleanBoolInt(body.is_visible, 1),
    },
  };
}

export function validateExperienceInput(body) {
  const company = cleanStr(body.company, 160);
  const position = cleanStr(body.position, 160);
  if (!company || !position) {
    return { error: "Company and position are required." };
  }
  return {
    data: {
      company,
      position,
      start_date: cleanStr(body.start_date, 40),
      end_date: cleanStr(body.end_date, 40),
      description: cleanStr(body.description, 2000),
      technologies: cleanStr(body.technologies, 400),
      display_order: cleanInt(body.display_order, 0),
      is_visible: cleanBoolInt(body.is_visible, 1),
    },
  };
}

export function validateSocialLinkInput(body) {
  const platform = cleanStr(body.platform, 80);
  const url = cleanStr(body.url, 500);
  if (!platform) return { error: "Platform name is required." };
  if (!isValidUrlOrRelative(url)) return { error: "Invalid URL." };
  return {
    data: {
      platform,
      url,
      icon_class: cleanStr(body.icon_class, 80) || "fas fa-link",
      display_order: cleanInt(body.display_order, 0),
      is_visible: cleanBoolInt(body.is_visible, 1),
    },
  };
}

export function validateSettingsInput(body) {
  const contact_email = cleanStr(body.contact_email, 160);
  if (contact_email && !validateEmail(contact_email)) {
    return { error: "Invalid contact email." };
  }
  let sectionVis = {
    about: true,
    education: true,
    skills: true,
    stats: true,
    projects: true,
    certificates: true,
    experience: true,
    contact: true,
  };
  if (body.section_visibility && typeof body.section_visibility === "object") {
    for (const k of Object.keys(sectionVis)) {
      if (k in body.section_visibility) {
        sectionVis[k] = Boolean(body.section_visibility[k]);
      }
    }
  }
  return {
    data: {
      hero_greeting: cleanStr(body.hero_greeting, 100) || "Hello, I'm",
      hero_cta_text: cleanStr(body.hero_cta_text, 80) || "Download Resume",
      about_heading: cleanStr(body.about_heading, 100) || "About Me",
      contact_heading: cleanStr(body.contact_heading, 100) || "Contact Me",
      contact_email,
      footer_text: cleanStr(body.footer_text, 200),
      seo_title: cleanStr(body.seo_title, 120) || "Abeelash R Portfolio",
      seo_description: cleanStr(body.seo_description, 320),
      section_visibility_json: JSON.stringify(sectionVis),
    },
  };
}

export const ALLOWED_MEDIA_TYPES = {
  "image/jpeg": { ext: "jpg", maxBytes: 5 * 1024 * 1024 },
  "image/png": { ext: "png", maxBytes: 5 * 1024 * 1024 },
  "image/webp": { ext: "webp", maxBytes: 5 * 1024 * 1024 },
  "application/pdf": { ext: "pdf", maxBytes: 10 * 1024 * 1024 },
};
