import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

async function hasColumn(table: string, column: string): Promise<boolean> {
  const cols = await db.all<{ name: string }>(`PRAGMA table_info(${table})`);
  return cols.some((c) => c.name === column);
}

async function ensureColumn(table: string, column: string, definition: string) {
  if (!(await hasColumn(table, column))) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

async function relaxActivitiesTypeCheckIfNeeded() {
  const row = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'activities'"
  );
  if (!row?.sql || !row.sql.includes('CHECK')) return;

  await db.pragma('foreign_keys = OFF');
  await db.transaction(async (tx) => {
    await tx.exec(`
      DROP TRIGGER IF EXISTS trg_project_completed;
      DROP TRIGGER IF EXISTS trg_project_reopened;
      DROP TRIGGER IF EXISTS trg_payment_logged;
      DROP TRIGGER IF EXISTS trg_meeting_followup;

      CREATE TABLE activities_new (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        agency_id  INTEGER,
        client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        type       TEXT NOT NULL,
        text       TEXT,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO activities_new (id, client_id, project_id, type, text, created_by, created_at)
      SELECT id, client_id, project_id, type, text, created_by, created_at FROM activities;
      DROP TABLE activities;
      ALTER TABLE activities_new RENAME TO activities;
      CREATE INDEX IF NOT EXISTS ix_activities_client ON activities(client_id, created_at);

      CREATE TRIGGER IF NOT EXISTS trg_project_completed AFTER UPDATE OF status ON projects
      WHEN NEW.status = 'Completed' AND OLD.status <> 'Completed'
      BEGIN
        UPDATE projects SET completed_date = date('now'), progress = 100 WHERE id = NEW.id;
        UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Completed Client' LIMIT 1)
          WHERE id = NEW.client_id
            AND NOT EXISTS (SELECT 1 FROM projects WHERE client_id = NEW.client_id AND id <> NEW.id
                            AND status NOT IN ('Completed','Cancelled'));
        INSERT INTO activities (agency_id, client_id, project_id, type, text)
          VALUES (NEW.agency_id, NEW.client_id, NEW.id, 'Project Completed', NEW.name);
      END;

      CREATE TRIGGER IF NOT EXISTS trg_project_reopened AFTER UPDATE OF status ON projects
      WHEN OLD.status = 'Completed' AND NEW.status <> 'Completed'
      BEGIN
        UPDATE projects SET completed_date = NULL WHERE id = NEW.id;
        UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Active Client' LIMIT 1) WHERE id = NEW.client_id;
        INSERT INTO activities (agency_id, client_id, project_id, type, text)
          VALUES (NEW.agency_id, NEW.client_id, NEW.id, 'Status Changed', 'Project reopened: ' || NEW.name);
      END;

      CREATE TRIGGER IF NOT EXISTS trg_payment_logged AFTER INSERT ON payments
      BEGIN
        INSERT INTO activities (agency_id, client_id, project_id, type, text)
          SELECT agency_id, client_id, id, 'Payment Received', 'Rs ' || NEW.amount || ' for ' || name FROM projects WHERE id = NEW.project_id;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_meeting_followup AFTER INSERT ON meetings
      WHEN NEW.next_followup_date IS NOT NULL AND NEW.client_id IS NOT NULL
      BEGIN
        INSERT INTO followups (agency_id, client_id, due_date, next_action, note)
          VALUES (NEW.agency_id, NEW.client_id, NEW.next_followup_date, NEW.next_action, 'From meeting on ' || NEW.meeting_date);
        UPDATE clients SET next_followup_date = NEW.next_followup_date, last_contact_date = NEW.meeting_date WHERE id = NEW.client_id;
        INSERT INTO activities (agency_id, client_id, type, text) VALUES (NEW.agency_id, NEW.client_id, 'Personal Meeting', NEW.discussion_summary);
      END;
    `);
  });
  await db.pragma('foreign_keys = ON');
}

async function migrateUsersDropSuperAdminIfNeeded() {
  const row = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  );
  // Always remove the hardcoded default admin account if present
  await db.run("DELETE FROM users WHERE LOWER(email) = 'admin@clientkhata.local'");

  if (!row?.sql || !row.sql.includes('super_admin')) return;

  await db.pragma('foreign_keys = OFF');
  await db.transaction(async (tx) => {
    await tx.exec(`
      CREATE TABLE users_new (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        agency_id     INTEGER,
        name          TEXT NOT NULL,
        email         TEXT NOT NULL UNIQUE,
        phone         TEXT,
        password_hash TEXT NOT NULL,
        role          TEXT NOT NULL DEFAULT 'member'
                      CHECK (role IN ('admin','manager','member','viewer')),
        active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, name, email, password_hash, role, active, created_at)
      SELECT id, name, email, password_hash,
             CASE WHEN role = 'super_admin' THEN 'admin' ELSE role END,
             active, created_at
      FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
  });
  await db.pragma('foreign_keys = ON');
}

async function migrateInvoicesUniquePerAgencyIfNeeded() {
  const row = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'invoices'"
  );
  if (!row?.sql || row.sql.includes('UNIQUE(agency_id, number)')) return;

  await db.pragma('foreign_keys = OFF');
  await db.transaction(async (tx) => {
    await tx.exec(`
      DROP TRIGGER IF EXISTS trg_invoices_updated;
      CREATE TABLE invoices_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        agency_id    INTEGER,
        number       TEXT NOT NULL,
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
        updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(agency_id, number)
      );
      INSERT INTO invoices_new (
        id, number, doc_type, client_id, project_id, status, issue_date, due_date,
        subtotal, discount, tax_total, total, notes, message_text, payment_id, custom_data, created_by, created_at, updated_at
      )
      SELECT id, number, doc_type, client_id, project_id, status, issue_date, due_date,
             subtotal, discount, tax_total, total, notes, message_text, payment_id, custom_data, created_by, created_at, updated_at
      FROM invoices;
      DROP TABLE invoices;
      ALTER TABLE invoices_new RENAME TO invoices;
      CREATE INDEX IF NOT EXISTS ix_invoices_client ON invoices(client_id);
      CREATE INDEX IF NOT EXISTS ix_invoices_status ON invoices(status);
      CREATE TRIGGER IF NOT EXISTS trg_invoices_updated AFTER UPDATE ON invoices WHEN NEW.updated_at = OLD.updated_at
      BEGIN
        UPDATE invoices SET updated_at = datetime('now') WHERE id = NEW.id;
      END;
    `);
  });
  await db.pragma('foreign_keys = ON');
}

async function migrateTriggersForAgencyId() {
  await db.exec(`
    DROP TRIGGER IF EXISTS trg_project_completed;
    CREATE TRIGGER IF NOT EXISTS trg_project_completed AFTER UPDATE OF status ON projects
    WHEN NEW.status = 'Completed' AND OLD.status <> 'Completed'
    BEGIN
      UPDATE projects SET completed_date = date('now'), progress = 100 WHERE id = NEW.id;
      UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Completed Client' LIMIT 1)
        WHERE id = NEW.client_id
          AND NOT EXISTS (SELECT 1 FROM projects WHERE client_id = NEW.client_id AND id <> NEW.id
                          AND status NOT IN ('Completed','Cancelled'));
      INSERT INTO activities (agency_id, client_id, project_id, type, text)
        VALUES (NEW.agency_id, NEW.client_id, NEW.id, 'Project Completed', NEW.name);
    END;

    DROP TRIGGER IF EXISTS trg_project_reopened;
    CREATE TRIGGER IF NOT EXISTS trg_project_reopened AFTER UPDATE OF status ON projects
    WHEN OLD.status = 'Completed' AND NEW.status <> 'Completed'
    BEGIN
      UPDATE projects SET completed_date = NULL WHERE id = NEW.id;
      UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Active Client' LIMIT 1) WHERE id = NEW.client_id;
      INSERT INTO activities (agency_id, client_id, project_id, type, text)
        VALUES (NEW.agency_id, NEW.client_id, NEW.id, 'Status Changed', 'Project reopened: ' || NEW.name);
    END;

    DROP TRIGGER IF EXISTS trg_payment_logged;
    CREATE TRIGGER IF NOT EXISTS trg_payment_logged AFTER INSERT ON payments
    BEGIN
      INSERT INTO activities (agency_id, client_id, project_id, type, text)
        SELECT agency_id, client_id, id, 'Payment Received', 'Rs ' || NEW.amount || ' for ' || name FROM projects WHERE id = NEW.project_id;
    END;

    DROP TRIGGER IF EXISTS trg_meeting_followup;
    CREATE TRIGGER IF NOT EXISTS trg_meeting_followup AFTER INSERT ON meetings
    WHEN NEW.next_followup_date IS NOT NULL AND NEW.client_id IS NOT NULL
    BEGIN
      INSERT INTO followups (agency_id, client_id, due_date, next_action, note)
        VALUES (NEW.agency_id, NEW.client_id, NEW.next_followup_date, NEW.next_action, 'From meeting on ' || NEW.meeting_date);
      UPDATE clients SET next_followup_date = NEW.next_followup_date, last_contact_date = NEW.meeting_date WHERE id = NEW.client_id;
      INSERT INTO activities (agency_id, client_id, type, text) VALUES (NEW.agency_id, NEW.client_id, 'Personal Meeting', NEW.discussion_summary);
    END;
  `);
}

export async function runMigrations() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id         TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  await ensureColumn('clients', 'deal_value', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('clients', 'expected_close_date', 'TEXT');
  await ensureColumn('clients', 'probability', 'INTEGER NOT NULL DEFAULT 20');
  await ensureColumn('clients', 'lost_reason', 'TEXT');
  await ensureColumn('clients', 'custom_data', "TEXT NOT NULL DEFAULT '{}'");
  await ensureColumn('projects', 'custom_data', "TEXT NOT NULL DEFAULT '{}'");

  await relaxActivitiesTypeCheckIfNeeded();

  if (fs.existsSync(MIGRATIONS_DIR)) {
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const applied = await db.get('SELECT 1 FROM schema_migrations WHERE id = ?', file);
      if (applied) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.run('INSERT INTO schema_migrations (id) VALUES (?)', file);
      });
    }
  }

  // Multi-tenant agency scoping columns across all tables
  await migrateUsersDropSuperAdminIfNeeded();
  await ensureColumn('users', 'agency_id', 'INTEGER');
  await ensureColumn('users', 'phone', 'TEXT');

  const tenantTables = [
    'statuses',
    'clients',
    'projects',
    'payments',
    'followups',
    'meetings',
    'activities',
    'documents',
    'templates',
    'message_log',
    'deals',
    'tasks',
    'services',
    'invoices',
    'saved_reports',
    'workflow_rules',
    'workflow_notifications',
    'tickets',
    'email_templates',
    'email_log',
  ];
  for (const tbl of tenantTables) {
    await ensureColumn(tbl, 'agency_id', 'INTEGER');
  }

  await migrateInvoicesUniquePerAgencyIfNeeded();
  await migrateTriggersForAgencyId();

  // Allow per-agency workflow_rules with identical names
  const wfTable = await db.get<{ sql?: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'workflow_rules'");
  if (wfTable?.sql && !wfTable.sql.includes('UNIQUE(agency_id, name)')) {
    await db.pragma('foreign_keys = OFF');
    await db.transaction(async (tx) => {
      await tx.exec(`
        CREATE TABLE workflow_rules_new (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          agency_id      INTEGER,
          name           TEXT NOT NULL,
          trigger_type   TEXT NOT NULL CHECK (trigger_type IN ('lead_created','status_changed','followup_overdue','payment_overdue','inactive_days')),
          trigger_config TEXT NOT NULL DEFAULT '{}',
          action_type    TEXT NOT NULL CHECK (action_type IN ('create_task','create_followup','change_status','add_activity','show_notification')),
          action_config  TEXT NOT NULL DEFAULT '{}',
          is_enabled     INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0,1)),
          is_default     INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
          last_run_at    TEXT,
          created_at     TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(agency_id, name)
        );
        INSERT INTO workflow_rules_new (id, agency_id, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default, last_run_at, created_at)
        SELECT id, agency_id, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default, last_run_at, created_at FROM workflow_rules;
        DROP TABLE workflow_rules;
        ALTER TABLE workflow_rules_new RENAME TO workflow_rules;
      `);
    });
    await db.pragma('foreign_keys = ON');
  }

  // Per-agency duplicate WhatsApp prevention (drop legacy global index)
  await db.exec(`
    DROP INDEX IF EXISTS ux_clients_whatsapp;
    CREATE UNIQUE INDEX IF NOT EXISTS ux_clients_agency_whatsapp
      ON clients(COALESCE(agency_id, 0), whatsapp)
      WHERE whatsapp IS NOT NULL AND archived = 0;
  `);
}
