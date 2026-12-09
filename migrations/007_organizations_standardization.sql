-- Migration 007: Standardize Multi-Tenant Isolation on `organizations` and `organization_id`

CREATE TABLE IF NOT EXISTS organizations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS organization_settings (
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key             TEXT NOT NULL,
  value           TEXT,
  PRIMARY KEY (organization_id, key)
);

CREATE TABLE IF NOT EXISTS organization_metadata_overrides (
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  entity          TEXT NOT NULL,
  overrides       TEXT NOT NULL DEFAULT '{}',
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (organization_id, entity)
);
