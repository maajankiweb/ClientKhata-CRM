-- Phase 5 Migration: Persistent document binary storage for serverless deployments (e.g. Vercel + Turso)

CREATE TABLE IF NOT EXISTS document_blobs (
  stored_path TEXT PRIMARY KEY,
  mime_type   TEXT,
  data        BLOB NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
