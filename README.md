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

- **Client & Lead Management:** Full client directory, auto-generated IDs (`C-001`), lead stages (`New Lead`, `Interested`, `Follow-up Required`, `Meeting Scheduled`, `Proposal Sent`, `Active Client`, `Completed Client`), custom statuses, and complete client profile timelines.
- **Follow-up Management & Personal Visits:** Daily/overdue follow-up queues, priority tags, and offline meeting/visit logs that automatically schedule the next follow-up task.
- **WhatsApp Click-to-Chat Templates:** Dynamic message templates (`{{Client Name}}`, `{{Company Name}}`, `{{Service Name}}`, `{{Follow-up Date}}`, `{{Pending Amount}}`) that open `wa.me` links with one click and log communication history honestly (`link_opened` status unless synced via an API webhook).
- **Projects & Portfolio CMS:** Track budgets, progress percentages, deadlines, deliverables, completed projects archive, and final client reports.
- **Payments & Revenue Ledger:** Track advances, milestone payments, automatic pending balances, and monthly revenue analytics.
- **Modern Fixed-Sidebar Dashboard:** Real-time KPI cards, interactive charts, global `Ctrl+K` search, light/dark modes, and a permanently fixed collapsible sidebar on desktop (responsive drawer on mobile).
- **Backup & Restore:** Download consistent `.db` snapshots with **Backup Now** and restore cleanly from **Settings**.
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

Open `http://localhost:3001` and sign in with the bootstrapped local admin account (`admin@clientkhata.local` / `admin123`), then change the password right away in **Team Management**.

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
