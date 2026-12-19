# ClientKhata CRM

**A free, open-source, local-first CRM for agencies and freelancers** — clients, leads, follow-ups, projects, invoices and payments in one workspace you own, with WhatsApp click-to-chat built into the daily workflow.

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)
[![CI](https://github.com/maajankiweb/ClientKhata-CRM/actions/workflows/ci.yml/badge.svg)](https://github.com/maajankiweb/ClientKhata-CRM/actions/workflows/ci.yml)
[![Last commit](https://img.shields.io/github/last-commit/maajankiweb/ClientKhata-CRM)](https://github.com/maajankiweb/ClientKhata-CRM/commits/main)
[![Stars](https://img.shields.io/github/stars/maajankiweb/ClientKhata-CRM?style=social)](https://github.com/maajankiweb/ClientKhata-CRM/stargazers)

🌐 **Live:** [clientkhata-crm.vercel.app](https://clientkhata-crm.vercel.app/) · 💻 **Source:** [github.com/maajankiweb/ClientKhata-CRM](https://github.com/maajankiweb/ClientKhata-CRM)

> *Khata* (खाता) is Hindi for a ledger or account book. ClientKhata is that ledger, rebuilt for how small agencies actually work: pipeline, follow-ups, delivery and money — without a per-seat SaaS bill.

---

## About

ClientKhata is built by **MaaJanki Web Tech** for digital agencies, web studios, consultants and freelancers who have outgrown spreadsheets but do not want their client list locked inside someone else's cloud.

It runs in two modes from the same codebase:

| Mode | Where data lives | Best for |
| --- | --- | --- |
| **Local-first (default)** | A single SQLite file, `data/crm.db`, plus `data/files/` on your own machine | Full data ownership, offline use, zero hosting cost |
| **Hosted (optional)** | [Turso](https://turso.tech/) (libSQL) behind Vercel serverless functions (`api/index.ts`, `vercel.json`) | Access from phone and desktop, multi-organization workspaces |

Fresh installs start **completely empty** — only default settings, pipeline statuses and WhatsApp message templates are seeded (`seed.sql`). There is no demo data and no hardcoded admin account; the first user registers an organization at `/register`.

## Highlights

- **Your data stays yours** — local SQLite by default, no telemetry, and git/CI guardrails (`.gitignore`, `.githooks/pre-commit`, GitHub Actions) that block committing databases, spreadsheets or `.env` files.
- **One workspace, end to end** — lead → client → project → quotation/invoice → payment, with follow-ups, meetings, tasks and tickets attached to the same client record.
- **WhatsApp-native follow-ups** — templated click-to-chat (`wa.me`) messages with variables such as `{{Client Name}}` and `{{Pending Amount}}`, logged to the client timeline.
- **Metadata-driven** — entities are described in `metadata/entities.json`; admins can rename labels and add custom fields in Settings without code changes.
- **Installable PWA + Capacitor config** — `public/manifest.webmanifest` and a service worker for phone install, plus `capacitor.config.ts` for native packaging (Android/iOS projects are generated with the `cap:add:*` scripts; they are not committed).

## Features

### Clients, leads & pipeline
- Client directory with auto-generated IDs (`C-001`) and per-client profile pages (`/clients/:id`)
- Drag-and-drop Kanban lead/deal pipeline (`D-001`) with stage totals, deal value, win probability, expected close date and lost-reason tracking
- Automatic "Status Changed" activity logging; global `Ctrl+K` search

### Follow-ups, calendar & tasks
- Daily and overdue follow-up queues with priority tags; meeting/visit logs that schedule the next follow-up
- Month / Week / Day / Agenda calendar covering follow-ups, meetings, deadlines and tasks, with Google Calendar add links, `.ics` export/upload and private iCal URL sync
- Tasks module (`T-001`) with "My Tasks" and overdue widgets on the dashboard

### Projects, services, money
- Projects with budgets, progress, deadlines and deliverables, plus a completed-projects archive and client reports
- Reusable services catalog with pricing and tax rates
- Auto-numbered quotations (`QT-001`) and invoices (`INV-001`) with discount/tax calculation and PDF download; paid invoices link to payments
- Payments and revenue ledger: advances, milestones, automatic pending balances, monthly revenue analytics

### Communication
- WhatsApp click-to-chat templates; history is logged honestly as `link_opened` unless a delivery webhook is connected — there is no WhatsApp Business API sending built in yet (it is on the roadmap)
- Light email via your own SMTP settings: reusable templates, single-recipient sends logged to the client timeline (no inbox sync, no mass email)
- Support tickets (`TCK-001`) per client with priority, status and assignment

### Platform
- Multi-organization workspaces with `organization_id` isolation across records, search, invoice numbering, notifications and the public lead form
- Custom fields (text, number, date, dropdown, checkbox) on Clients, Projects, Deals, Tasks and Invoices — rendered in forms, tables, filters and exports
- Saved report builder (date range, source, status, assignee) with table/bar/line/pie output and CSV/Excel export; per-user dashboard widget layout
- Workflow rules engine with four built-in, toggleable rules (lead created, status changed, overdue follow-ups/payments, inactive leads)
- Optional public lead-capture form (`/lead-form`) with embeddable snippet, honeypot and IP rate limiting
- Excel/CSV import (`.xlsx`, `.xls`, `.csv`) via UI or CLI, and one-click exports
- Database-backed notifications, backup/restore of `.db` snapshots from Settings, light/dark themes, responsive layout with a fixed collapsible sidebar

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide icons |
| Backend | Node.js, Express 5, `tsx`, Multer (uploads), Nodemailer (SMTP) |
| Database | SQLite via `better-sqlite3` locally; Turso / libSQL (`@libsql/client`) when hosted |
| Spreadsheets | SheetJS (`xlsx`) |
| Auth | `crypto.scryptSync` password hashing, HMAC-SHA256 session tokens |
| Mobile | PWA (manifest + service worker); Capacitor 9 config for Android/iOS |
| Hosting | Self-hosted Node, or Vercel (`vercel.json`) + Turso |

## Project Structure

```text
src/
  pages/         # Dashboard, Clients, Leads, Calendar, Tasks, Follow-ups,
                 # Meetings, Projects, Invoices, Payments, Services,
                 # Documents, WhatsApp, Email, Tickets, Workflows, Reports…
  components/    # Layout, charts, modals, mobile UI, report builder
  context/       # Auth, theme, metadata, feedback
  lib/           # API client, route definitions (src/lib/routes.ts), formatting
server/
  routes/        # 23 Express route modules (auth, clients, deals, invoices…)
  app.ts         # Express app; db.ts, auth.ts, pdf.ts, workflows.ts, seed.ts
api/index.ts     # Vercel serverless entry point
metadata/        # entities.json — metadata schema engine definitions
migrations/      # 001–007 SQL migrations
schema.sql       # Database schema
seed.sql         # Default settings + WhatsApp templates only (no demo data)
public/          # PWA manifest, service worker, icons, images
```

## Getting Started

### Prerequisites
- Node.js (a current LTS) and npm

### Run locally

```bash
git clone https://github.com/maajankiweb/ClientKhata-CRM.git
cd ClientKhata-CRM
npm install
npm run hooks:install   # privacy pre-commit hook
cp .env.example .env
npm run build
npm start
```

Open [http://localhost:3001](http://localhost:3001), choose **Create Organization**, and register your workspace.

For development with hot reload (client + server together):

```bash
npm run dev
npm run typecheck
```

### Import an existing spreadsheet

Upload `.xlsx` / `.xls` / `.csv` from **Settings → Import Excel / CSV Spreadsheet**, or place the file at `data/import/Agency_Work_Report.xlsx` (git-ignored) and run:

```bash
npm run import:local
```

## Environment Variables

Copy `.env.example` to `.env`. Everything below is optional for a plain local run except where noted; never commit a real `.env`.

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `3001` in the docs) |
| `DB_PATH` | Path to the local SQLite database (default under `data/`) |
| `TURSO_DATABASE_URL` | Turso/libSQL URL — enables hosted mode |
| `TURSO_AUTH_TOKEN` | Turso auth token (hosted mode) |
| `AUTH_SECRET` | Long random string used to sign sessions (required for hosted mode) |

SMTP credentials for the email module are configured in the app's own settings rather than `.env.example`; treat them as secrets wherever you store them.

## Deployment

- **Self-hosted:** `npm run build && npm start` on any machine or VPS; data stays in `data/crm.db`. For phone access on your own network, the repo documents local HTTPS (`npm run setup:https`, mkcert) and private remote access via Tailscale.
- **Vercel + Turso:** import the repo into Vercel (build command and rewrites are in `vercel.json`), create a Turso database, and set `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `AUTH_SECRET` in the Vercel project settings. Migrations `001`–`007` initialise automatically on first request. The public deployment at [clientkhata-crm.vercel.app](https://clientkhata-crm.vercel.app/) runs this way.

## Roadmap

From the project roadmap — not yet shipped:

- [ ] Optional WhatsApp Business Cloud API webhook adapter for verified delivery/read receipts
- [ ] Printable PDF invoice & project completion report templates
- [ ] Scheduled automatic local SQLite backups
- [ ] Docker Compose / single-binary local packaging

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). One rule is non-negotiable: **never commit real client data, spreadsheets, databases or secrets**, and never add demo rows to the seed — fresh installs must always start empty. Please make sure `npm run typecheck` and `npm run build` pass before opening a pull request. Security issues: see [SECURITY.md](SECURITY.md).

## Disclaimer

ClientKhata is provided as-is under the MIT License, without warranty. If you self-host it, you are responsible for backups, access control and protecting the machine or Turso database that holds your client data. WhatsApp click-to-chat opens WhatsApp with a pre-filled message; delivery is not confirmed by ClientKhata unless you connect a verified API/webhook yourself.

## License

[MIT](LICENSE) © 2026 ClientKhata (MaaJanki Web Tech)

## Author

Built and maintained by **MaaJanki Web Tech** — [maajankiwebtech.com](https://maajankiwebtech.com/) · [@maajankiweb](https://github.com/maajankiweb)
