# Changelog

All notable changes to **ClientKhata** will be documented in this file.

## [1.0.0] - 2026-12-09

### Added
- **Local-First SQLite Architecture**: Single-file SQLite database (`data/crm.db`) with WAL mode, foreign keys, automatic client code triggers (`C-001`), payment finance views, and automatic follow-up sync.
- **Complete CRM & CMS Modules**: Business Overview, All Clients, Leads & Prospects, Follow-ups, Meetings & Visits, Projects, Completed Projects, Reports & Portfolio, WhatsApp Click-to-Chat with templates, Payments & Revenue, Documents, Team Management (RBAC), Analytics, Notifications, and Settings.
- **Fixed & Collapsible Sidebar**: Persistent viewport-height sidebar with expand/collapse toggle, mobile drawer, global `Ctrl+K` search, and light/dark mode.
- **Zero-Demo Clean Install & Idempotent Excel Importer**: Fresh installs start completely empty; `npm run import:local` and UI spreadsheet import safely migrate Excel/CSV sheets without duplicates.
- **Backup & Restore**: One-click SQLite `.db` backup download and restore from Settings.
- **Privacy & CI Guardrails**: `.gitignore`, `.githooks/pre-commit`, and GitHub Actions CI privacy check to prevent accidental commits of databases, spreadsheets, or `.env` files.
