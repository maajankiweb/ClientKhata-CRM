-- Local-first Agency CRM: SQLite schema
-- Run once on first start:  sqlite3 data/crm.db < schema.sql
-- Money is stored as whole rupees (INTEGER). Dates are ISO text: YYYY-MM-DD.
-- Phone numbers are stored normalized: digits only with country code, e.g. 919876543210.

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ---------- Users & settings ----------
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,                -- hash with bcrypt/argon2 in the app, never plain text
  role          TEXT NOT NULL DEFAULT 'member'
                CHECK (role IN ('super_admin','admin','manager','member','viewer')),
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Custom lead/client statuses (user can add more from Settings)
CREATE TABLE IF NOT EXISTS statuses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_closed  INTEGER NOT NULL DEFAULT 0 CHECK (is_closed IN (0,1))  -- Not Interested / Lost
);

INSERT OR IGNORE INTO statuses (id, name, sort_order, is_closed) VALUES
  (1,'New Lead',1,0),(2,'Interested',2,0),(3,'Follow-up Required',3,0),
  (4,'Meeting Scheduled',4,0),(5,'Personally Contacted',5,0),(6,'Proposal Sent',6,0),
  (7,'Active Client',7,0),(8,'Completed Client',8,0),
  (9,'Not Interested',9,1),(10,'Lost',10,1);

-- ---------- Clients & leads ----------
CREATE TABLE IF NOT EXISTS clients (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  code               TEXT UNIQUE,                       -- C-001, filled by trigger
  name               TEXT NOT NULL,
  business_name      TEXT,
  contact_person     TEXT,
  phone              TEXT CHECK (phone IS NULL OR (length(phone) BETWEEN 10 AND 15 AND phone NOT GLOB '*[^0-9]*')),
  whatsapp           TEXT CHECK (whatsapp IS NULL OR (length(whatsapp) BETWEEN 10 AND 15 AND whatsapp NOT GLOB '*[^0-9]*')),
  email              TEXT,
  address            TEXT,
  city               TEXT,
  source             TEXT NOT NULL DEFAULT 'Other',    -- Website, Referral, Social Media, Personal Visit...
  category           TEXT,
  service_required   TEXT,
  status_id          INTEGER NOT NULL DEFAULT 1 REFERENCES statuses(id),
  assigned_to        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  last_contact_date  TEXT,
  next_followup_date TEXT,
  notes              TEXT,
  archived           INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Duplicate prevention: one active record per WhatsApp number
CREATE UNIQUE INDEX IF NOT EXISTS ux_clients_whatsapp
  ON clients(whatsapp) WHERE whatsapp IS NOT NULL AND archived = 0;
CREATE INDEX IF NOT EXISTS ix_clients_status ON clients(status_id);
CREATE INDEX IF NOT EXISTS ix_clients_next_fu ON clients(next_followup_date);

-- ---------- Projects ----------
CREATE TABLE IF NOT EXISTS projects (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  code             TEXT UNIQUE,                        -- P-001
  client_id        INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  name             TEXT NOT NULL,
  description      TEXT,
  status           TEXT NOT NULL DEFAULT 'Not Started'
                   CHECK (status IN ('Not Started','Planning','In Progress','Under Review',
                                     'Waiting for Client','On Hold','Completed','Cancelled')),
  progress         INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  start_date       TEXT,
  deadline         TEXT,
  completed_date   TEXT,
  budget           INTEGER NOT NULL DEFAULT 0 CHECK (budget >= 0),
  payment_due_date TEXT,
  assigned_to      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  deliverables     TEXT,
  internal_notes   TEXT,
  client_feedback  TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_projects_client ON projects(client_id);
CREATE INDEX IF NOT EXISTS ix_projects_status ON projects(status);

-- ---------- Payments ----------
CREATE TABLE IF NOT EXISTS payments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  amount     INTEGER NOT NULL CHECK (amount > 0),
  paid_on    TEXT,                                      -- nullable for imported rows with unknown date
  method     TEXT CHECK (method IS NULL OR method IN ('UPI','Bank Transfer','Cash','Cheque','Other')),
  kind       TEXT NOT NULL DEFAULT 'payment' CHECK (kind IN ('advance','payment')),
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_payments_project ON payments(project_id);

-- ---------- Follow-ups ----------
CREATE TABLE IF NOT EXISTS followups (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  due_date     TEXT NOT NULL,
  due_time     TEXT,
  priority     TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','not_interested')),
  next_action  TEXT,
  note         TEXT,
  completed_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_followups_due ON followups(status, due_date);

-- ---------- Meetings / personal visits ----------
CREATE TABLE IF NOT EXISTS meetings (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id          INTEGER REFERENCES clients(id) ON DELETE SET NULL,  -- set once the person becomes a lead
  person_name        TEXT NOT NULL,
  business_name      TEXT,
  phone              TEXT,
  whatsapp           TEXT,
  location           TEXT,
  meeting_date       TEXT NOT NULL,
  purpose            TEXT,
  discussion_summary TEXT,
  requirements       TEXT,
  interest_level     TEXT CHECK (interest_level IS NULL OR interest_level IN ('High','Medium','Low')),
  potential_budget   INTEGER,
  next_action        TEXT,
  next_followup_date TEXT,
  notes              TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------- Activity timeline ----------
CREATE TABLE IF NOT EXISTS activities (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  type       TEXT NOT NULL CHECK (type IN ('New Client Added','Phone Call','WhatsApp','Personal Meeting','Email',
             'Proposal Sent','Project Started','Status Changed','Payment Received','Report Delivered',
             'Project Completed','Note','Archived')),
  text       TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_activities_client ON activities(client_id, created_at);

-- ---------- Documents (files live on disk, DB stores the path) ----------
CREATE TABLE IF NOT EXISTS documents (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  project_id  INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL DEFAULT 'Other'
              CHECK (kind IN ('Proposal','Agreement','Invoice','Report','Deliverable','Image','Other')),
  filename    TEXT NOT NULL,
  stored_path TEXT NOT NULL,                            -- e.g. data/files/C-001/P-001/report.pdf
  mime_type   TEXT,
  size_bytes  INTEGER,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------- WhatsApp templates & honest message log ----------
CREATE TABLE IF NOT EXISTS templates (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  name      TEXT NOT NULL UNIQUE,
  category  TEXT NOT NULL DEFAULT 'General',            -- New Lead, Existing Client, Payment...
  body      TEXT NOT NULL,                              -- variables: {{Client Name}}, {{Company Name}}, {{Service Name}}, {{Follow-up Date}}, {{Pending Amount}}
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE IF NOT EXISTS message_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id   INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  template_id INTEGER REFERENCES templates(id) ON DELETE SET NULL,
  body        TEXT NOT NULL,
  channel     TEXT NOT NULL DEFAULT 'whatsapp_link',
  -- 'link_opened' only means the wa.me link was opened. sent/delivered/read are set ONLY by a real WhatsApp Business API webhook.
  status      TEXT NOT NULL DEFAULT 'link_opened'
              CHECK (status IN ('link_opened','sent','delivered','read','failed')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------- Triggers ----------
CREATE TRIGGER IF NOT EXISTS trg_clients_code AFTER INSERT ON clients WHEN NEW.code IS NULL
BEGIN
  UPDATE clients SET code = 'C-' || printf('%03d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_projects_code AFTER INSERT ON projects WHEN NEW.code IS NULL
BEGIN
  UPDATE projects SET code = 'P-' || printf('%03d', NEW.id) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_clients_updated AFTER UPDATE ON clients WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE clients SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_projects_updated AFTER UPDATE ON projects WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE projects SET updated_at = datetime('now') WHERE id = NEW.id;
END;

-- Completing a project: stamp date, set 100%, mark client Completed, log it
CREATE TRIGGER IF NOT EXISTS trg_project_completed AFTER UPDATE OF status ON projects
WHEN NEW.status = 'Completed' AND OLD.status <> 'Completed'
BEGIN
  UPDATE projects SET completed_date = date('now'), progress = 100 WHERE id = NEW.id;
  UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Completed Client')
    WHERE id = NEW.client_id
      AND NOT EXISTS (SELECT 1 FROM projects WHERE client_id = NEW.client_id AND id <> NEW.id
                      AND status NOT IN ('Completed','Cancelled'));
  INSERT INTO activities (client_id, project_id, type, text)
    VALUES (NEW.client_id, NEW.id, 'Project Completed', NEW.name);
END;

-- Reopening a completed project
CREATE TRIGGER IF NOT EXISTS trg_project_reopened AFTER UPDATE OF status ON projects
WHEN OLD.status = 'Completed' AND NEW.status <> 'Completed'
BEGIN
  UPDATE projects SET completed_date = NULL WHERE id = NEW.id;
  UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Active Client') WHERE id = NEW.client_id;
  INSERT INTO activities (client_id, project_id, type, text)
    VALUES (NEW.client_id, NEW.id, 'Status Changed', 'Project reopened: ' || NEW.name);
END;

-- Payment received -> timeline entry + last contact
CREATE TRIGGER IF NOT EXISTS trg_payment_logged AFTER INSERT ON payments
BEGIN
  INSERT INTO activities (client_id, project_id, type, text)
    SELECT client_id, id, 'Payment Received', 'Rs ' || NEW.amount || ' for ' || name FROM projects WHERE id = NEW.project_id;
END;

-- Saving a meeting with a next follow-up date on a known client creates the follow-up task
CREATE TRIGGER IF NOT EXISTS trg_meeting_followup AFTER INSERT ON meetings
WHEN NEW.next_followup_date IS NOT NULL AND NEW.client_id IS NOT NULL
BEGIN
  INSERT INTO followups (client_id, due_date, next_action, note)
    VALUES (NEW.client_id, NEW.next_followup_date, NEW.next_action, 'From meeting on ' || NEW.meeting_date);
  UPDATE clients SET next_followup_date = NEW.next_followup_date, last_contact_date = NEW.meeting_date WHERE id = NEW.client_id;
  INSERT INTO activities (client_id, type, text) VALUES (NEW.client_id, 'Personal Meeting', NEW.discussion_summary);
END;

-- ---------- Views used by the dashboard ----------
CREATE VIEW IF NOT EXISTS v_project_finance AS
SELECT p.id AS project_id, p.code, p.name, p.client_id, p.status, p.budget,
       COALESCE(SUM(pay.amount), 0)            AS received,
       p.budget - COALESCE(SUM(pay.amount), 0) AS due,
       CASE
         WHEN p.budget - COALESCE(SUM(pay.amount), 0) <= 0 THEN 'Paid'
         WHEN p.payment_due_date IS NOT NULL AND p.payment_due_date < date('now') THEN 'Overdue'
         WHEN COALESCE(SUM(pay.amount), 0) = 0 THEN 'Unpaid'
         ELSE 'Partially Paid'
       END AS payment_status
FROM projects p LEFT JOIN payments pay ON pay.project_id = p.id
GROUP BY p.id;

CREATE VIEW IF NOT EXISTS v_followups AS
SELECT f.*, c.name AS client_name, c.whatsapp,
       CASE WHEN f.status <> 'pending' THEN f.status
            WHEN f.due_date < date('now') THEN 'overdue'
            WHEN f.due_date = date('now') THEN 'today'
            ELSE 'upcoming' END AS bucket
FROM followups f JOIN clients c ON c.id = f.client_id
WHERE c.archived = 0;

CREATE VIEW IF NOT EXISTS v_monthly_revenue AS
SELECT strftime('%Y-%m', paid_on) AS month, SUM(amount) AS revenue
FROM payments WHERE paid_on IS NOT NULL GROUP BY month ORDER BY month;

CREATE VIEW IF NOT EXISTS v_dashboard AS
SELECT
  (SELECT COUNT(*) FROM clients WHERE archived = 0) AS total_clients,
  (SELECT COUNT(*) FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.archived = 0 AND s.name = 'Active Client') AS active_clients,
  (SELECT COUNT(*) FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.archived = 0 AND s.name = 'New Lead') AS new_leads,
  (SELECT COUNT(*) FROM projects WHERE status = 'Completed') AS completed_projects,
  (SELECT COUNT(*) FROM projects WHERE status NOT IN ('Completed','Cancelled')) AS pending_projects,
  (SELECT COUNT(*) FROM v_followups WHERE bucket = 'today') AS followups_today,
  (SELECT COUNT(*) FROM v_followups WHERE bucket = 'overdue') AS overdue_followups,
  (SELECT COALESCE(SUM(amount), 0) FROM payments) AS total_revenue,
  (SELECT COALESCE(SUM(due), 0) FROM v_project_finance WHERE status <> 'Cancelled' AND due > 0) AS pending_payments,
  (SELECT ROUND(100.0 * SUM(CASE WHEN s.name IN ('Active Client','Completed Client') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1)
     FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.archived = 0) AS conversion_rate_pct;
