# ClientKhata - Open Source CRM for Agencies and Freelancers

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)
[![CI & Privacy Guard](https://github.com/maajankiweb/ClientKhata-CRM/actions/workflows/ci.yml/badge.svg)](https://github.com/maajankiweb/ClientKhata-CRM/actions/workflows/ci.yml)
[![GitHub last commit](https://img.shields.io/github/last-commit/maajankiweb/ClientKhata-CRM)](https://github.com/maajankiweb/ClientKhata-CRM/commits/main)
[![GitHub stars](https://img.shields.io/github/stars/maajankiweb/ClientKhata-CRM?style=social)](https://github.com/maajankiweb/ClientKhata-CRM/stargazers)

**ClientKhata** (*from Hindi "khata" — ledger/accounts*) is a free **open source CRM**, **local-first**, **self-hosted** **agency CRM** built for **client management**, **lead management**, **follow-up management**, project tracking, payment ledgers, and **WhatsApp** communication powered by **SQLite**. Every client record, invoice, meeting note, and file stays safely in `data/crm.db` on your own machine—no cloud servers, no subscriptions, and zero telemetry.

---

## Preview

![ClientKhata Social Preview](assets/social-preview.svg)

---

## Features

- **Client & Lead Pipeline (Kanban + Deals):** Full client directory, auto-generated IDs (`C-001`, `D-001`), drag-and-drop Kanban pipeline across stages (`statuses` table) with Edit & Delete controls on every lead/deal card, deal value, win probability, expected close date, lost reason tracking, stage totals, and automatic `"Status Changed"` activity logging.
- **Calendar, Google Calendar & Tasks:** Month/Week/Day/Agenda calendar color-coding follow-ups, meetings, project deadlines, tasks, and optional Google Calendar events (1-click **Add to Google Calendar**, `.ics` export/upload, or private iCal URL sync) with click-to-open details; full Tasks module (`T-001`) with "My Tasks" and overdue task widgets on the dashboard.
- **JSON Metadata Schema Engine:** Clients, Projects, Deals, Tasks, and Invoices are described in `metadata/entities.json` with SQLite overrides so admins can rename field labels and add custom fields in Settings without code changes.
- **Follow-up Management & Personal Visits:** Daily/overdue follow-up queues, priority tags, and offline meeting/visit logs that automatically schedule the next follow-up task.
- **WhatsApp Click-to-Chat Templates:** Dynamic message templates (`{{Client Name}}`, `{{Company Name}}`, `{{Service Name}}`, `{{Follow-up Date}}`, `{{Pending Amount}}`) that open `wa.me` links with one click and log communication history honestly (`link_opened` status unless synced via an API webhook).
- **Projects & Portfolio CMS:** Track budgets, progress percentages, deadlines, deliverables, completed projects archive, and final client reports.
- **Services Catalog, Quotations & Invoices:** Reusable services catalog with pricing and tax rates; auto-numbered quotations (`QT-001`) and invoices (`INV-001`) with discount/tax calculation, one-click PDF download, generated WhatsApp/email covering message text, and automatic linking of paid invoices to payments.
- **Saved Reports & Customizable Dashboard:** Filterable report builder (date range, source, status, assigned user) with table, bar, line, and pie/donut chart outputs plus CSV/Excel export; per-user dashboard customization to show, hide, and reorder KPI cards and widgets.
- **Payments & Revenue Ledger:** Track advances, milestone payments, automatic pending balances, and monthly revenue analytics.
- **Support Tickets & Light Email (SMTP):** Per-client Tickets/Issues tracker (`TCK-001`) with priority, status, assignment, and resolution dates; reusable email templates and single-recipient email sending via your own SMTP settings (logged directly to the client activity timeline; no mass email or inbox sync).
- **Modern Fixed-Sidebar Dashboard & Page-wise Routing:** Real-time customizable KPI cards and charts, interactive analytics, global `Ctrl+K` search, light/dark modes, persistent breadcrumbs, dynamic page titles, unique URLs per sidebar view (`/dashboard`, `/clients`, `/clients/:id`, `/leads`, etc.), and a permanently fixed collapsible sidebar on desktop (responsive drawer on mobile).
- **Multi-Organization Workspace & Dual-Environment Storage (`organization_id` Isolation):** Register directly from `/register` (Organization Name, Owner Name, Email, Phone, Password) — no hardcoded default admin or Super Admin accounts. When cloned locally without `TURSO_DATABASE_URL`, all records and uploaded files stay strictly inside local SQLite (`data/crm.db` and `data/files/`). When hosted on Vercel with `TURSO_DATABASE_URL`, all organizations and uploaded document blobs persist in remote Turso (`libSQL`) with strict `organization_id` isolation across every table, search query, invoice number sequence, custom field, notification, report, portable backup, and public lead form (`/lead-form?org=<id>`).
- **Persistent Notifications & Reminders:** Database-backed notification history (`notifications` table) for overdue follow-ups, due payments, overdue tasks, and workflows with **All / Unread / Read** filters, individual **Mark as Read / Unread**, and **Mark All as Read**.
- **Backup & Restore:** Download consistent `.db` snapshots with **Backup Now** and restore cleanly from **Settings**.
- **Workflow Automation & Public Lead Form (Optional):** Simple workflow rules engine with 4 built-in rules (toggleable) for lead created, status changed, overdue follow-ups/payments, and inactive leads. Includes an optional standalone public lead capture form (`/lead-form`) and embeddable HTML snippet protected by honeypot + IP rate limiting (*note: external website embedding requires the app to be reachable from the internet, so this feature is optional*).
- **Custom Fields Across Forms, Lists, Filters & Exports:** Admins can add text, number, date, dropdown, and checkbox fields to Clients and Projects (plus Deals, Tasks, and Invoices) in Settings; custom fields render automatically in forms, table columns, filter bars, and CSV/Excel exports.
- **Excel / CSV Import & Export:** Idempotent migration from `.xlsx`, `.xls`, and `.csv` via CLI (`npm run import:local`) or UI, plus one-click `.xlsx`/`.csv` exports.

---

## Why Local-First & Privacy

Your business and client contact lists belong strictly to you:

- **Zero Demo Data:** Fresh clones start completely empty (only default settings, statuses, and WhatsApp message templates are created).
- **Zero Cloud / Zero Telemetry:** ClientKhata makes zero outbound network calls to analytics, tracking, or sync servers.
- **Single-File Storage:** Everything resides in `data/crm.db` and `data/files/` on your own computer.
- **Git Privacy Guardrails:** `.gitignore`, `.githooks/pre-commit`, and GitHub Actions CI prevent committing any `.db`, `.sqlite`, `.xlsx`, `.xls`, `.csv`, `.env`, or `data/` files.

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/maajankiweb/ClientKhata-CRM.git
cd ClientKhata-CRM

# 2. Install dependencies
npm install

# 3. Install the local privacy pre-commit hook
npm run hooks:install

# 4. Set up local environment config
cp .env.example .env

# 5. Build and start ClientKhata
npm run build
npm start
```

Open `http://localhost:3001` (or `/register`), create your organization workspace via **Create Organization**, and start managing your CRM. Zero default administrator or hardcoded credentials are seeded.

### Optional: Import Your Local Excel Sheet

Place your Excel sheet at `data/import/Agency_Work_Report.xlsx` (excluded by `.gitignore`) and run:

```bash
npm run import:local
```

You can also upload `.xlsx`, `.xls`, or `.csv` files directly from **Settings → Import Excel / CSV Spreadsheet**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend:** Node.js, Express 5, `tsx`, Multer
- **Database:** SQLite via `better-sqlite3` (WAL mode, foreign keys, triggers, SQL views)
- **Spreadsheets:** SheetJS (`xlsx`)
- **Security:** Local `crypto.scryptSync` password hashing + HMAC-SHA256 session tokens

---

## Roadmap

- [ ] Optional WhatsApp Business Cloud API webhook adapter for verified delivery/read receipts
- [ ] Printable PDF invoice & project completion report templates
- [ ] Scheduled automatic local SQLite backups inside `data/backups/`
- [ ] Docker Compose / single-binary local packaging

---

## About Us

**ClientKhata** ([https://clientkhata-crm.vercel.app/](https://clientkhata-crm.vercel.app/)) is built by **Maajanki Web Tech** for digital agencies, web studios, consultants, and freelancers who outgrow spreadsheets (`Excel` / `Google Sheets`) but do not want expensive per-seat SaaS subscriptions or third-party cloud lock-in.

- **Live / Web URL:** [https://clientkhata-crm.vercel.app/](https://clientkhata-crm.vercel.app/)
- **Source Repository:** [https://github.com/maajankiweb/ClientKhata-CRM](https://github.com/maajankiweb/ClientKhata-CRM)

Our philosophy is simple:
- **100% Data Ownership:** Your leads, client contacts, invoices, meeting notes, and deliverables stay inside your own `data/crm.db` SQLite file on your own machine (or your own self-hosted server).
- **Practical Daily Workflows:** Built around how agencies actually work—WhatsApp click-to-chat follow-ups, Kanban lead/deal pipelines, project milestones, quotations/invoices, and support tickets in one fast workspace.
- **Open & Extensible:** Metadata-driven entities (`metadata/entities.json`), custom fields, and local workflow rules let every team tailor ClientKhata cleanly.

### Optional: Deploy to Vercel + Turso (Mobile & Cloud Access)

ClientKhata runs 100% locally with `data/crm.db` by default, and also includes built-in support for **Vercel Serverless Functions** (`api/index.ts`, `vercel.json`) backed by **Turso (libSQL)** so you can access your CRM from mobile and desktop at `https://your-app.vercel.app/`:

1. Create a free SQLite database on [Turso](https://turso.tech/) and copy your `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
2. In your Vercel project **Settings → Environment Variables**, add:
   - `TURSO_DATABASE_URL` (e.g. `libsql://your-db.turso.io`)
   - `TURSO_AUTH_TOKEN`
   - `AUTH_SECRET` (any long random string)
3. Deploy (or redeploy) on Vercel. Tables and migrations (`001`–`007`) initialize automatically on first request, and organizations can register directly from `/register` with strict `organization_id` workspace isolation.

> **Dual-Environment Storage Note:** Without `TURSO_DATABASE_URL` (local machine mode), ClientKhata stores all CRM data and uploaded files strictly inside `data/crm.db` and `data/files/` with zero external network calls. When `TURSO_DATABASE_URL` is configured (Vercel Live App mode), ClientKhata automatically stores all organizations' records and document blobs in your Turso (`libSQL`) database with strict `organization_id` tenant separation.

---

## Mobile App (PWA), Local HTTPS & Phone Access

ClientKhata works as a mobile-first **Progressive Web App (PWA)** and optional native **Capacitor** shell while keeping all data local-first.

### 1. Install ClientKhata on Your Phone (PWA)
- **Android (Chrome / Edge):** Open ClientKhata over HTTPS and tap **Install App** on the banner or choose **⋮ → Install app**.
- **iPhone / iPad (Safari):** Open ClientKhata over HTTPS, tap the **Share** icon, and choose **Add to Home Screen**.
- **Offline Behavior:** Static assets and the app shell load from the versioned Service Worker (`public/sw.js`). When the server is unreachable, an **Offline** banner appears and active-session views remain readable in read-only mode without persisting sensitive API secrets after your session ends. When an update is available, tap **Refresh** on the update bar.

### 2. Serve Over Local HTTPS (`mkcert`) for Phone PWA Install
Browsers require HTTPS to install PWAs on non-localhost devices:

```bash
# Install mkcert (e.g. winget install FiloSottile.mkcert / brew install mkcert)
npm run setup:https
npm run build
npm start
```

This creates local trusted certs in `certs/localhost.pem` and `certs/localhost-key.pem` (gitignored) covering `localhost` and your LAN IPv4 addresses. `server/index.ts` automatically starts HTTPS when those files exist.

### 3. Private Remote Access via Tailscale (Recommended over Port Forwarding)
To reach your home or office computer securely from your phone anywhere without opening router ports or exposing ClientKhata to the public internet:

1. Install [Tailscale](https://tailscale.com/) on both your host PC and phone.
2. Keep ClientKhata bound to `127.0.0.1` (default) and run:
   ```bash
   tailscale serve https / http://127.0.0.1:3001
   ```
3. Open your private `https://<machine-name>.<tailnet>.ts.net` URL on your phone — authenticated end-to-end with WireGuard encryption and valid HTTPS for PWA installation.
4. *(Optional LAN Wi-Fi Mode)* You can opt into LAN binding (`0.0.0.0`) inside **Settings → Phone Access & Network Security**, which displays a security warning and your LAN URL. **Never expose your local SQLite server directly to the public internet.**

### 4. Phase 2: Native Packaging (Capacitor Android & iOS) + Portable Backup
Wrap the exact same React UI with Capacitor (`capacitor.config.ts`, `src/lib/nativeSqlite.ts`):

```bash
npm run build
npx cap add android   # or ios on macOS
npm run cap:sync
npm run cap:open:android
```

Use **Settings → Desktop ↔ Phone Portable Exchange** (`clientkhata-portable-YYYY-MM-DD.json`) to export/import agency records between desktop and phone offline without any cloud sync.

---

## Contributing, License & FAQ

### Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md). Never include real client data, spreadsheets, or `.db` files in pull requests.

### License
Released under the [MIT License](LICENSE).

### FAQ
- **Does ClientKhata send my data to any server?** No. It runs 100% on `localhost` using local SQLite (`data/crm.db`).
- **What happens if I run `npm run import:local` twice?** It is idempotent—existing clients and projects are skipped so duplicates are never created.
- **How do I back up my CRM?** Copy `data/crm.db` (and `data/files/`), or click **Backup Now** in Settings.

---

Build by **Maajanki Web Tech**
