-- Phase 6 Migration: Multi-tenant Agencies, Password Resets, Persistent Notifications

CREATE TABLE IF NOT EXISTS agencies (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  agency_id  INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  dedupe_key TEXT,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  link       TEXT,
  is_read    INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0,1)),
  read_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_notifications_agency_key
  ON notifications(agency_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_notifications_agency_read
  ON notifications(agency_id, is_read, id DESC);

CREATE TABLE IF NOT EXISTS agency_settings (
  agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  key       TEXT NOT NULL,
  value     TEXT,
  PRIMARY KEY (agency_id, key)
);

CREATE TABLE IF NOT EXISTS agency_metadata_overrides (
  agency_id  INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  entity     TEXT NOT NULL,
  overrides  TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (agency_id, entity)
);
