# Abeelash R Portfolio & Cloudflare CMS

Personal portfolio website preserved with its original HTML/CSS/JS neon design, animations (SVG dragon, canvas particles, typing effect, scroll reveal), and upgraded with a full **Cloudflare Workers + D1 + R2** Admin Management System.

## Architecture

- **Public Portfolio (`/`)**: Preserved `index.html`, `style.css`, `script.js`, `dragon.js`, `login.html`, and existing assets. Dynamically hydrates published content from `GET /api/portfolio` with automatic fallback to static HTML.
- **Worker Backend (`src/index.js`)**: Modular REST API, server-side authentication, CSRF protection, rate limiting, and asset/media routing.
- **Database (`migrations/`)**: Cloudflare D1 (`admin_users`, `admin_sessions`, `login_rate_limits`, `profile`, `education`, `skills`, `projects`, `certificates`, `experience`, `social_links`, `site_settings`, `media`, `portfolio_drafts`, `content_versions`).
- **Media Storage (`R2`)**: Uploaded images (`JPG`, `JPEG`, `PNG`, `WebP`) and `PDF`s stored in Cloudflare R2 and served at `/media/*`.
- **Admin Dashboard (`/admin` & `/admin/login`)**: Protected CMS for managing all sections, uploading media, previewing drafts at `/preview`, publishing snapshots, and restoring historical versions.

## Local Development & Testing

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Apply D1 migrations locally:**
   ```bash
   npm run db:migrate:local
   ```

3. **Run automated test suite:**
   ```bash
   npm test
   ```

4. **Start local Cloudflare Worker dev server:**
   ```bash
   npm run dev:local
   ```
   - Public site: `http://localhost:8787/`
   - Admin login & initial setup: `http://localhost:8787/admin/login`
   - Admin dashboard: `http://localhost:8787/admin`
   - Live draft preview: `http://localhost:8787/preview`

## Initial Admin Setup

1. Open `/admin/login` when `admin_users` is empty to create your first administrator account.
2. *(Optional Hardening)* Set `ADMIN_SETUP_TOKEN` as a Cloudflare Worker secret so initial setup requires that token:
   ```bash
   npx wrangler secret put ADMIN_SETUP_TOKEN
   ```

## Cloudflare Production & Staging Setup (Manual Approval Required)

> **Safety Note:** Never commit secrets or real database IDs if private. Test in staging before deploying to production.

1. **Create D1 Databases:**
   ```bash
   npx wrangler d1 create portfolio-db-staging
   npx wrangler d1 create portfolio-db
   ```
   Copy the returned `database_id` values into `wrangler.toml`.

2. **Create R2 Buckets:**
   ```bash
   npx wrangler r2 bucket create portfolio-media-staging
   npx wrangler r2 bucket create portfolio-media
   ```

3. **Apply Remote Migrations:**
   ```bash
   npm run db:migrate:staging
   npm run db:migrate:prod
   ```

4. **Deploy:**
   ```bash
   npm run deploy:staging
   # After verifying staging:
   npm run deploy:prod
   ```
