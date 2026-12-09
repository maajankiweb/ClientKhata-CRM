-- Phase 4 Migration: Tickets / Issues, Email Templates, Single Email Log

CREATE TABLE IF NOT EXISTS tickets (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT UNIQUE,
  client_id     INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  subject       TEXT NOT NULL,
  description   TEXT,
  priority      TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low','Medium','High','Urgent')),
  status        TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','In Progress','Waiting on Client','Resolved','Closed')),
  assigned_to   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_date TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_tickets_client ON tickets(client_id);
CREATE INDEX IF NOT EXISTS ix_tickets_status ON tickets(status);

CREATE TRIGGER IF NOT EXISTS trg_tickets_code AFTER INSERT ON tickets WHEN NEW.code IS NULL
BEGIN
  UPDATE tickets SET code = 'TCK-' || printf('%03d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_tickets_updated AFTER UPDATE ON tickets WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE tickets SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS email_templates (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  category   TEXT NOT NULL DEFAULT 'General',
  subject    TEXT NOT NULL,
  body       TEXT NOT NULL,
  is_active  INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO email_templates (name, category, subject, body) VALUES
  ('Welcome Email', 'Onboarding', 'Welcome to {{Company Name}} — Next Steps', 'Hello {{Client Name}},\n\nThank you for connecting with {{Company Name}}. We are excited to work with you on {{Service Name}}.\n\nBest regards,\n{{Company Name}}'),
  ('Proposal / Quote Follow-up', 'Sales', 'Following up on our proposal for {{Client Name}}', 'Hello {{Client Name}},\n\nI wanted to follow up on the proposal we shared for {{Service Name}}. Please let us know if you have any questions or would like to schedule a quick call.\n\nBest regards,\n{{Company Name}}'),
  ('Payment Reminder', 'Billing', 'Gentle Payment Reminder — {{Company Name}}', 'Hello {{Client Name}},\n\nThis is a friendly reminder regarding your pending balance of {{Pending Amount}}. Please let us know once processed.\n\nThank you,\n{{Company Name}}');

CREATE TABLE IF NOT EXISTS email_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id     INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  template_id   INTEGER REFERENCES email_templates(id) ON DELETE SET NULL,
  to_email      TEXT NOT NULL,
  subject       TEXT NOT NULL,
  body          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','failed')),
  error_message TEXT,
  sent_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
