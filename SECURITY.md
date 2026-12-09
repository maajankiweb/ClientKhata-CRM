# Security Policy

## Local-First Architecture & Privacy

ClientKhata is designed to run **100% locally** on your own machine:

- All business, client, project, and payment data lives in a single local SQLite file (`data/crm.db`).
- There is **no cloud sync**, **no external database**, and **no telemetry or analytics**.
- Passwords are hashed locally with per-user random salts using Node.js `crypto.scryptSync`.
- Sessions are signed with HMAC-SHA256 using `AUTH_SECRET` from your local `.env`.

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.x     | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue with exploit details. Instead, report it privately to the maintainers via GitHub Security Advisories or contact Maajanki Web Tech directly with:

1. A description of the vulnerability and potential impact
2. Steps to reproduce locally
3. Any suggested fix or patch
