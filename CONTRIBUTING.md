# Contributing to ClientKhata

Thank you for considering contributing to **ClientKhata** ("Build by Maajanki Web Tech")!

## Critical Privacy Rule

**Never commit real client data, spreadsheets, databases, or secrets.**

- Do NOT commit anything inside `data/`, `backups/`, or `uploads/`.
- Do NOT commit `.db`, `.sqlite`, `.xlsx`, `.xls`, `.csv`, or `.env` files.
- Do NOT add fake/demo client rows to `seed.sql` or application code. Fresh installs must always start empty.

## Local Development Setup

```bash
git clone https://github.com/maajankiweb/ClientKhata-CRM.git
cd ClientKhata-CRM
npm install
npm run hooks:install
cp .env.example .env
npm run dev
```

## Pull Request Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run build` succeeds
- [ ] No database files, spreadsheets, `.env`, or real client data are staged
- [ ] Light and dark modes work properly for any UI changes
- [ ] Follows existing TypeScript, Express, and Tailwind CSS conventions
