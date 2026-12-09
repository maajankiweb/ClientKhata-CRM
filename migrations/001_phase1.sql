-- Phase 1 Migration: Deals, Tasks, Entity Metadata Overrides

CREATE TABLE IF NOT EXISTS deals (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  code                TEXT UNIQUE,
  client_id           INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  service             TEXT,
  status_id           INTEGER NOT NULL DEFAULT 1 REFERENCES statuses(id),
  deal_value          INTEGER NOT NULL DEFAULT 0 CHECK (deal_value >= 0),
  expected_close_date TEXT,
  probability         INTEGER NOT NULL DEFAULT 20 CHECK (probability BETWEEN 0 AND 100),
  lost_reason         TEXT,
  next_followup_date  TEXT,
  assigned_to         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes               TEXT,
  custom_data         TEXT NOT NULL DEFAULT '{}',
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_deals_client ON deals(client_id);
CREATE INDEX IF NOT EXISTS ix_deals_status ON deals(status_id);

CREATE TRIGGER IF NOT EXISTS trg_deals_code AFTER INSERT ON deals WHEN NEW.code IS NULL
BEGIN
  UPDATE deals SET code = 'D-' || printf('%03d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_deals_updated AFTER UPDATE ON deals WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE deals SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS tasks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  code         TEXT UNIQUE,
  title        TEXT NOT NULL,
  description  TEXT,
  due_date     TEXT,
  priority     TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  status       TEXT NOT NULL DEFAULT 'Todo' CHECK (status IN ('Todo','In Progress','Blocked','Done')),
  client_id    INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  project_id   INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  assigned_to  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  completed_at TEXT,
  custom_data  TEXT NOT NULL DEFAULT '{}',
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_tasks_due ON tasks(status, due_date);
CREATE INDEX IF NOT EXISTS ix_tasks_assigned ON tasks(assigned_to, status);

CREATE TRIGGER IF NOT EXISTS trg_tasks_code AFTER INSERT ON tasks WHEN NEW.code IS NULL
BEGIN
  UPDATE tasks SET code = 'T-' || printf('%03d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_tasks_updated AFTER UPDATE ON tasks WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE tasks SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS entity_metadata_overrides (
  entity      TEXT PRIMARY KEY,
  overrides   TEXT NOT NULL DEFAULT '{}',
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
