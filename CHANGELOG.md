# Changelog

All notable changes to **ClientKhata** will be documented in this file.

## [2.2.0] - Unified Dual-Environment Storage & `organization_id` Isolation

### Changed
- **Standardized `organization_id` Multi-Tenant Isolation (`migrations/007_organizations_standardization.sql`, `server/migrations.ts`, `server/auth.ts`, `server/routes/*`)**: Migrated `agencies` / `agency_id` / `agency_settings` / `agency_metadata_overrides` cleanly to `organizations` / `organization_id` / `organization_settings` / `organization_metadata_overrides` without data loss. Updated HMAC session tokens (`{ uid, oid, exp }`), protected API queries, invoice numbering, search, dashboard metrics, reports, file downloads (`/data/files/*`), portable export/import, and public lead forms (`/lead-form?org=...`) to enforce strict `organization_id` isolation.
- **Unified Dual-Environment Storage**: Local runs without `TURSO_DATABASE_URL` keep all records strictly in `data/crm.db` and `data/files/` (preserving any legacy Excel-imported records by assigning them only to the first local organization); Vercel/Turso deployments persist all registered organizations and document blobs in Turso (`libSQL`) using the exact same schema and migrations.
- **Frontend Organization Workspace UI (`src/pages/LoginPage.tsx`, `src/pages/WorkflowsPage.tsx`, `src/components/Layout.tsx`, `src/pages/AdminPages.tsx`)**: Updated registration, workspace labels, page titles, and lead form embed snippets to `Organization Name` and `organization_id` (while accepting `agency_name` / `agency_id` aliases for backwards compatibility).

## [2.1.1] - Lead Edit/Delete Actions, Deals Guide, Google Calendar Sync & GitHub Navbar

### Added
- **Lead Edit & Delete Everywhere (`src/pages/LeadsPage.tsx`, `src/pages/ClientsPage.tsx`, `src/pages/ClientProfilePage.tsx`)**: Added Edit and Delete controls to every lead card (Kanban and Cards views), mobile client cards, and client profile header, plus a step-by-step **How Deals Work** guide inside Deals mode.
- **Google Calendar Integration (`server/routes/calendar.ts`, `src/pages/CalendarPage.tsx`)**: Added 1-click **Add to Google Calendar** links on events, `/api/calendar/ics` export for Google Calendar import, optional Google Calendar private iCal URL sync, and offline `.ics` file upload.
- **Landing Page Navbar GitHub Link (`src/pages/LandingPage.tsx`)**: Replaced the navbar `Get Started` button with a direct **GitHub** repository link (`https://github.com/maajankiweb/ClientKhata-CRM`).

## [2.1.0] - Mobile-First Responsive UI, Installable PWA, Phone Security & Capacitor

### Added
- **Mobile-First Responsive Shell & Breakpoints (`src/components/Layout.tsx`, `src/components/MobileUI.tsx`, `src/components/QuickCreateSheet.tsx`)**: Desktop (`>=1024px`) fixed collapsible sidebar, Tablet (`768-1023px`) collapsed icon-only sidebar, and Mobile (`<768px`) fixed top bar + 5-item bottom tab bar (`Dashboard`, `Clients`, `Follow-ups`, `Projects`, `More` bottom sheet) + floating `+` quick-add sheet (`New Lead / Client`, `New Follow-up`, `New Project`, `New Payment`).
- **App-Like Mobile Interactions**: `Today at a Glance` queue first on mobile (`DashboardPage`), stacked client/project/payment cards with one-tap `tel:` Call & pre-filled WhatsApp buttons, swipe-right Done / swipe-left Snooze `+3d` on follow-ups (with accessible buttons), pull-to-refresh lists, skeleton loaders, bottom-sheet filters, full-screen mobile form sheets with sticky Save & `16px+` inputs, Agenda default on mobile `CalendarPage`, horizontal swipe Kanban with Move-to menu, haptics (`navigator.vibrate`), toasts, and `prefers-reduced-motion` + system-following Dark/Light theme.
- **Mobile-First Landing Page (`src/pages/LandingPage.tsx`)**: Stacked CTA hero with local WebP mockups (`public/images/*.webp`), sticky bottom `Get Started` bar on mobile, hamburger drawer, 1-column features grid, and accordion FAQ with zero external font/CDN calls.
- **Installable PWA (`public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`)**: Standalone manifest (`192x192`, `512x512`, `maskable 512x512`, `apple-touch-icon.png`), iOS meta tags, versioned shell cache with automatic old-cache cleanup & `New version available — Refresh` banner, `beforeinstallprompt` install banner + iPhone Share → Add to Home Screen instructions, and session-only read-only Offline fallback.
- **Phone Access Security & Local HTTPS (`scripts/setup-https.mjs`, `server/index.ts`, `server/app.ts`)**: `httpOnly` + `SameSite=Lax` (+ `Secure` on HTTPS) session cookies, login/signup/reset rate limiting, origin-restricted CORS, authenticated `/data/files/*` access, localhost (`127.0.0.1`) default bind with Settings opt-in LAN toggle + warning, `mkcert` local HTTPS script, and Tailscale Serve instructions.
- **Phase 2 Native Packaging (`capacitor.config.ts`, `src/lib/nativeSqlite.ts`)**: Capacitor Android/iOS project config, on-device SQLite bridge, and Desktop ↔ Phone Portable JSON Backup Export/Import in Settings.

## [2.0.0] - Agency Signup, Data Isolation, Persistent Notifications & URL Routing

### Added
- **Agency Registration & Authentication (`/register`, `/login`, `/forgot-password`, `/reset-password`)**: Agencies register directly with Agency Name, Owner Name, Email Address, Phone Number, Password, and Confirm Password. Added secure password reset flow and in-app password change.
- **Strict Multi-Agency Workspace Isolation (`migrations/006_agency_auth_notifications.sql`)**: Added `agencies`, `password_resets`, `notifications`, `agency_settings`, and `agency_metadata_overrides`, scoping all CRM tables (`clients`, `projects`, `deals`, `tasks`, `followups`, `meetings`, `payments`, `invoices`, `tickets`, `services`, `email_templates`, `email_log`, `saved_reports`, `workflow_rules`, `documents`, `notifications`, `users`) by `agency_id`. Existing local Excel-imported rows bind to the first registered local agency while preserving every record.
- **Persistent Notifications & Reminders**: Stored live reminders and workflow alerts in `notifications` with **All / Unread / Read** filter tabs, individual **Mark as Read / Unread**, **Mark All as Read**, visual read/unread states, and full notification history.
- **Page-wise Sidebar URL Routing & Breadcrumbs**: Assigned unique History API routes to every sidebar menu item and client profile (`/clients/:id`), added active sidebar highlighting, browser Back/Forward (`popstate`) support, dynamic `document.title`, and clickable breadcrumbs while keeping the fixed sidebar.

### Removed
- **Default Admin Login & Super Admin Role**: Removed `admin@clientkhata.local` / `admin123` seeding and eliminated all `super_admin` roles, checks, and UI references across backend, frontend, schema, and docs.

## [1.4.1] - Vercel & Turso (libSQL) Support

### Added
- **Dual Database Engine (`server/db.ts`)**: Runs locally with `better-sqlite3` (`data/crm.db`) by default, and automatically switches to **Turso / libSQL** (`@libsql/client`) when `TURSO_DATABASE_URL` is configured.
- **Vercel Serverless Entry (`api/index.ts`, `vercel.json`)**: Routes `/api/*`, `/lead-form`, and `/data/files/*` to the Express serverless handler while serving the React SPA from `dist/`.
- **Serverless Document Storage (`migrations/005_document_blobs.sql`)**: Stores uploaded files in `document_blobs` when running in Turso/serverless mode so uploads persist across requests.

## [1.4.0] - Phase 4 (Support Tickets & Light SMTP Email)

### Added
- **Support Tickets & Issues**: Per-client ticket tracking (`tickets` table, `TCK-001` codes) with subject, description, priority (`Low`, `Medium`, `High`, `Urgent`), status (`Open`, `In Progress`, `Waiting on Client`, `Resolved`, `Closed`), assigned user, automatic `resolved_date`, and client profile integration.
- **Email Templates & Single Email via SMTP**: Starter and custom email templates (`email_templates` table), Settings SMTP configuration + connection test, single-recipient email composer via `nodemailer` logged in `email_log` and `activities` timeline (mass email explicitly blocked).

## [1.3.0] - Phase 3 (Workflows, Custom Fields & Public Lead Form)

### Added
- **Workflow Rules Engine**: Triggers (`lead_created`, `status_changed`, `followup_overdue`, `payment_overdue`, `inactive_days`) and actions (`create_task`, `create_followup`, `change_status`, `add_activity`, `show_notification`) with 4 default rules that can be enabled/disabled or extended.
- **Custom Fields in Lists, Filters & CSV/Excel Exports**: Admin-added custom fields (`text`, `number`, `date`, `select`, `checkbox`) on Clients & Projects now appear across forms, list columns, filter bars, and CSV/Excel exports.
- **Public Lead Capture Form**: Standalone `/lead-form` page and copyable HTML/iframe embed snippets creating `New Lead` records with source `Website`, protected by a honeypot trap and IP rate limiter (10 requests / 15 min).

## [1.2.0] - Phase 2 (Reports, Customizable Dashboard, Services & Invoices)

### Added
- **Services Catalog**: Manage reusable agency services (`services` table, `SRV-001` codes) with default price, tax %, and category.
- **Quotations & Invoices**: Create auto-numbered `QT-001` / `INV-001` documents with line items, discount, tax, local PDF generation (`/api/invoices/:id/pdf`), status tracking (`Draft`, `Sent`, `Accepted`, `Paid`, `Overdue`), generated covering WhatsApp/email message text, and automatic payment linking when marked `Paid`.
- **Saved Reports Builder**: Filterable reports (date range, source, status, assigned user) with Table, Bar, Line, and Pie/Donut chart output and CSV/Excel export.
- **Customizable Dashboard**: Per-user layout preferences (`dashboard_layouts` table) to show, hide, and reorder KPI cards and charts/widgets.

## [1.1.0] - Phase 1 (Pipeline, Calendar, Tasks & Metadata)

### Added
- **Kanban Pipeline & Deals**: Drag-and-drop Kanban board for leads and multi-opportunity deals (`deals` table, `D-001` codes) with `deal_value`, `expected_close_date`, `probability`, `lost_reason`, stage pipeline totals, and automatic `"Status Changed"` activity logging.
- **Calendar View**: Month, Week, and Day views color-coding follow-ups, meetings, project deadlines, and tasks with click-to-open detail/action modals.
- **Tasks Module**: Full Tasks management (`tasks` table, `T-001` codes) linked to clients, projects, and assigned team members, plus "My Tasks" and "Overdue Tasks" widgets on the dashboard.
- **JSON Metadata Schema & Migrations**: `metadata/entities.json` and `migrations/001_phase1.sql` (`schema_migrations` tracking) enabling safe schema upgrades and Settings-based label overrides and custom fields.

## [1.0.0] - 2026-12-09

### Added
- **Local-First SQLite Architecture**: Single-file SQLite database (`data/crm.db`) with WAL mode, foreign keys, automatic client code triggers (`C-001`), payment finance views, and automatic follow-up sync.
- **Complete CRM & CMS Modules**: Business Overview, All Clients, Leads & Prospects, Follow-ups, Meetings & Visits, Projects, Completed Projects, Reports & Portfolio, WhatsApp Click-to-Chat with templates, Payments & Revenue, Documents, Team Management (RBAC), Analytics, Notifications, and Settings.
- **Fixed & Collapsible Sidebar**: Persistent viewport-height sidebar with expand/collapse toggle, mobile drawer, global `Ctrl+K` search, and light/dark mode.
- **Zero-Demo Clean Install & Idempotent Excel Importer**: Fresh installs start completely empty; `npm run import:local` and UI spreadsheet import safely migrate Excel/CSV sheets without duplicates.
- **Backup & Restore**: One-click SQLite `.db` backup download and restore from Settings.
- **Privacy & CI Guardrails**: `.gitignore`, `.githooks/pre-commit`, and GitHub Actions CI privacy check to prevent accidental commits of databases, spreadsheets, or `.env` files.
