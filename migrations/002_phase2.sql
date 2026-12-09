-- Phase 2 Migration: Saved Reports, Dashboard Layouts, Services Catalog, Quotations & Invoices

CREATE TABLE IF NOT EXISTS saved_reports (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  entity       TEXT NOT NULL DEFAULT 'clients'
               CHECK (entity IN ('clients','deals','projects','payments','tasks','invoices')),
  filters_json TEXT NOT NULL DEFAULT '{}',
  chart_type   TEXT NOT NULL DEFAULT 'bar' CHECK (chart_type IN ('bar','line','pie')),
  group_by     TEXT NOT NULL DEFAULT 'status',
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dashboard_layouts (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  config_json TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS services (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT UNIQUE,
  name          TEXT NOT NULL,
  description   TEXT,
  default_price INTEGER NOT NULL DEFAULT 0 CHECK (default_price >= 0),
  tax_pct       REAL NOT NULL DEFAULT 18 CHECK (tax_pct >= 0 AND tax_pct <= 100),
  category      TEXT NOT NULL DEFAULT 'General',
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TRIGGER IF NOT EXISTS trg_services_code AFTER INSERT ON services WHEN NEW.code IS NULL
BEGIN
  UPDATE services SET code = 'SRV-' || printf('%03d', NEW.id) WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS invoices (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  number       TEXT NOT NULL UNIQUE,
  doc_type     TEXT NOT NULL DEFAULT 'Invoice' CHECK (doc_type IN ('Quotation','Invoice')),
  client_id    INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  project_id   INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  status       TEXT NOT NULL DEFAULT 'Draft'
               CHECK (status IN ('Draft','Sent','Accepted','Paid','Overdue')),
  issue_date   TEXT NOT NULL,
  due_date     TEXT,
  subtotal     INTEGER NOT NULL DEFAULT 0,
  discount     INTEGER NOT NULL DEFAULT 0,
  tax_total    INTEGER NOT NULL DEFAULT 0,
  total        INTEGER NOT NULL DEFAULT 0,
  notes        TEXT,
  message_text TEXT,
  payment_id   INTEGER REFERENCES payments(id) ON DELETE SET NULL,
  custom_data  TEXT NOT NULL DEFAULT '{}',
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_invoices_client ON invoices(client_id);
CREATE INDEX IF NOT EXISTS ix_invoices_status ON invoices(status);

CREATE TRIGGER IF NOT EXISTS trg_invoices_updated AFTER UPDATE ON invoices WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE invoices SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TABLE IF NOT EXISTS invoice_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id  INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  service_id  INTEGER REFERENCES services(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  description TEXT,
  quantity    REAL NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price  INTEGER NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  tax_pct     REAL NOT NULL DEFAULT 0 CHECK (tax_pct >= 0),
  line_total  INTEGER NOT NULL DEFAULT 0
);
