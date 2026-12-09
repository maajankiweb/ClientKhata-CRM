import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

async function hasTable(table: string): Promise<boolean> {
  const row = await db.get<{ name?: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    table
  );
  return Boolean(row?.name);
}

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
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        organization_id INTEGER,
        client_id       INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        project_id      INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        type            TEXT NOT NULL,
        text            TEXT,
        created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at      TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO activities_new (id, client_id, project_id, type, text, created_by, created_at)
      SELECT id, client_id, project_id, type, text, created_by, created_at FROM activities;
      DROP TABLE activities;
      ALTER TABLE activities_new RENAME TO activities;
      CREATE INDEX IF NOT EXISTS ix_activities_client ON activities(client_id, created_at);
    `);
  });
  await db.pragma('foreign_keys = ON');
}

async function migrateUsersDropSuperAdminIfNeeded() {
  const row = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  );
  // Always remove any legacy default admin account if present
  await db.run("DELETE FROM users WHERE LOWER(email) = 'admin@clientkhata.local'");

  if (!row?.sql || !row.sql.includes('super_admin')) return;

  await db.pragma('foreign_keys = OFF');
  await db.transaction(async (tx) => {
    await tx.exec(`
      CREATE TABLE users_new (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        organization_id INTEGER,
        name            TEXT NOT NULL,
        email           TEXT NOT NULL UNIQUE,
        phone           TEXT,
        password_hash   TEXT NOT NULL,
        role            TEXT NOT NULL DEFAULT 'member'
                        CHECK (role IN ('admin','manager','member','viewer')),
        active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
        created_at      TEXT NOT NULL DEFAULT (datetime('now'))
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

async function migrateLegacyAgenciesToOrganizations() {
  if (await hasTable('agencies')) {
    await db.exec(`
      INSERT OR IGNORE INTO organizations (id, name, owner_name, email, phone, created_at)
      SELECT id, name, owner_name, email, phone, created_at FROM agencies;
    `);
  }
  if (await hasTable('agency_settings')) {
    await db.exec(`
      INSERT OR IGNORE INTO organization_settings (organization_id, key, value)
      SELECT agency_id, key, value FROM agency_settings;
    `);
  }
  if (await hasTable('agency_metadata_overrides')) {
    await db.exec(`
      INSERT OR IGNORE INTO organization_metadata_overrides (organization_id, entity, overrides, updated_at)
      SELECT agency_id, entity, overrides, updated_at FROM agency_metadata_overrides;
    `);
  }
}

async function migrateNotificationsTableIfNeeded() {
  const row = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'notifications'"
  );
  if (!row?.sql) return;

  const hasAgencyCol = await hasColumn('notifications', 'agency_id');
  const hasOrgCol = await hasColumn('notifications', 'organization_id');
  if (!hasAgencyCol && hasOrgCol) return;

  const orgExpr = hasOrgCol && hasAgencyCol
    ? 'COALESCE(organization_id, agency_id)'
    : hasOrgCol
      ? 'organization_id'
      : 'agency_id';

  await db.pragma('foreign_keys = OFF');
  await db.transaction(async (tx) => {
    await tx.exec(`
      DROP INDEX IF EXISTS ux_notifications_agency_key;
      DROP INDEX IF EXISTS ix_notifications_agency_read;
      DROP INDEX IF EXISTS ux_notifications_org_key;
      DROP INDEX IF EXISTS ix_notifications_org_read;

      CREATE TABLE notifications_new (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        dedupe_key      TEXT,
        type            TEXT NOT NULL,
        title           TEXT NOT NULL,
        message         TEXT NOT NULL,
        link            TEXT,
        is_read         INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0,1)),
        read_at         TEXT,
        created_at      TEXT NOT NULL DEFAULT (datetime('now'))
      );

      INSERT INTO notifications_new (id, organization_id, dedupe_key, type, title, message, link, is_read, read_at, created_at)
      SELECT id, ${orgExpr}, dedupe_key, type, title, message, link, is_read, read_at, created_at
      FROM notifications
      WHERE ${orgExpr} IS NOT NULL;

      DROP TABLE notifications;
      ALTER TABLE notifications_new RENAME TO notifications;

      CREATE UNIQUE INDEX IF NOT EXISTS ux_notifications_org_key
        ON notifications(organization_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS ix_notifications_org_read
        ON notifications(organization_id, is_read, id DESC);
    `);
  });
  await db.pragma('foreign_keys = ON');
}

async function migrateInvoicesUniquePerOrganizationIfNeeded() {
  const row = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'invoices'"
  );
  if (!row?.sql || row.sql.includes('UNIQUE(organization_id, number)')) return;

  const hasAgencyCol = await hasColumn('invoices', 'agency_id');
  const hasOrgCol = await hasColumn('invoices', 'organization_id');
  const orgExpr = hasOrgCol && hasAgencyCol
    ? 'COALESCE(organization_id, agency_id)'
    : hasOrgCol
      ? 'organization_id'
      : hasAgencyCol
        ? 'agency_id'
        : 'NULL';

  await db.pragma('foreign_keys = OFF');
  await db.transaction(async (tx) => {
    // Preserve invoice_items in memory in case remote Turso keeps foreign_keys=ON during DROP TABLE invoices
    const savedItems = await tx.all<any>(
      'SELECT id, invoice_id, service_id, name, description, quantity, unit_price, tax_pct, line_total FROM invoice_items'
    );
    await tx.exec(`
      DROP TRIGGER IF EXISTS trg_invoices_updated;
      CREATE TABLE invoices_new (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        organization_id INTEGER,
        number          TEXT NOT NULL,
        doc_type        TEXT NOT NULL DEFAULT 'Invoice' CHECK (doc_type IN ('Quotation','Invoice')),
        client_id       INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
        project_id      INTEGER REFERENCES projects(id) ON DELETE SET NULL,
        status          TEXT NOT NULL DEFAULT 'Draft'
                        CHECK (status IN ('Draft','Sent','Accepted','Paid','Overdue')),
        issue_date      TEXT NOT NULL,
        due_date        TEXT,
        subtotal        INTEGER NOT NULL DEFAULT 0,
        discount        INTEGER NOT NULL DEFAULT 0,
        tax_total       INTEGER NOT NULL DEFAULT 0,
        total           INTEGER NOT NULL DEFAULT 0,
        notes           TEXT,
        message_text    TEXT,
        payment_id      INTEGER REFERENCES payments(id) ON DELETE SET NULL,
        custom_data     TEXT NOT NULL DEFAULT '{}',
        created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at      TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(organization_id, number)
      );
      INSERT INTO invoices_new (
        id, organization_id, number, doc_type, client_id, project_id, status, issue_date, due_date,
        subtotal, discount, tax_total, total, notes, message_text, payment_id, custom_data, created_by, created_at, updated_at
      )
      SELECT id, ${orgExpr}, number, doc_type, client_id, project_id, status, issue_date, due_date,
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
    for (const item of savedItems) {
      await tx.run(
        `INSERT OR IGNORE INTO invoice_items (id, invoice_id, service_id, name, description, quantity, unit_price, tax_pct, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id,
        item.invoice_id,
        item.service_id,
        item.name,
        item.description,
        item.quantity,
        item.unit_price,
        item.tax_pct,
        item.line_total
      );
    }
  });
  await db.pragma('foreign_keys = ON');
}

async function migrateTriggersForOrganizationId() {
  const existing = await db.get<{ sql?: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'trg_meeting_followup'"
  );
  if (existing?.sql && existing.sql.includes('NEW.organization_id')) return;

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
      INSERT INTO activities (organization_id, client_id, project_id, type, text)
        VALUES (NEW.organization_id, NEW.client_id, NEW.id, 'Project Completed', NEW.name);
    END;

    DROP TRIGGER IF EXISTS trg_project_reopened;
    CREATE TRIGGER IF NOT EXISTS trg_project_reopened AFTER UPDATE OF status ON projects
    WHEN OLD.status = 'Completed' AND NEW.status <> 'Completed'
    BEGIN
      UPDATE projects SET completed_date = NULL WHERE id = NEW.id;
      UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Active Client' LIMIT 1) WHERE id = NEW.client_id;
      INSERT INTO activities (organization_id, client_id, project_id, type, text)
        VALUES (NEW.organization_id, NEW.client_id, NEW.id, 'Status Changed', 'Project reopened: ' || NEW.name);
    END;

    DROP TRIGGER IF EXISTS trg_payment_logged;
    CREATE TRIGGER IF NOT EXISTS trg_payment_logged AFTER INSERT ON payments
    BEGIN
      INSERT INTO activities (organization_id, client_id, project_id, type, text)
        SELECT organization_id, client_id, id, 'Payment Received', 'Rs ' || NEW.amount || ' for ' || name FROM projects WHERE id = NEW.project_id;
    END;

    DROP TRIGGER IF EXISTS trg_meeting_followup;
    CREATE TRIGGER IF NOT EXISTS trg_meeting_followup AFTER INSERT ON meetings
    WHEN NEW.next_followup_date IS NOT NULL AND NEW.client_id IS NOT NULL
    BEGIN
      INSERT INTO followups (organization_id, client_id, due_date, next_action, note)
        VALUES (NEW.organization_id, NEW.client_id, NEW.next_followup_date, NEW.next_action, 'From meeting on ' || NEW.meeting_date);
      UPDATE clients SET next_followup_date = NEW.next_followup_date, last_contact_date = NEW.meeting_date WHERE id = NEW.client_id;
      INSERT INTO activities (organization_id, client_id, type, text) VALUES (NEW.organization_id, NEW.client_id, 'Personal Meeting', NEW.discussion_summary);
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

  await migrateLegacyAgenciesToOrganizations();
  await migrateUsersDropSuperAdminIfNeeded();
  await ensureColumn('users', 'organization_id', 'INTEGER');
  await ensureColumn('users', 'phone', 'TEXT');
  if (await hasColumn('users', 'agency_id')) {
    await db.exec('UPDATE users SET organization_id = agency_id WHERE organization_id IS NULL AND agency_id IS NOT NULL;');
  }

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
    await ensureColumn(tbl, 'organization_id', 'INTEGER');
    if (await hasColumn(tbl, 'agency_id')) {
      await db.exec(`UPDATE ${tbl} SET organization_id = agency_id WHERE organization_id IS NULL AND agency_id IS NOT NULL;`);
    }
  }

  await migrateNotificationsTableIfNeeded();
  await migrateInvoicesUniquePerOrganizationIfNeeded();
  await migrateTriggersForOrganizationId();

  // Allow per-organization workflow_rules with identical names
  const wfTable = await db.get<{ sql?: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'workflow_rules'");
  if (wfTable?.sql && !wfTable.sql.includes('UNIQUE(organization_id, name)')) {
    const wfHasAgency = await hasColumn('workflow_rules', 'agency_id');
    const wfOrgExpr = wfHasAgency ? 'COALESCE(organization_id, agency_id)' : 'organization_id';
    await db.pragma('foreign_keys = OFF');
    await db.transaction(async (tx) => {
      await tx.exec(`
        CREATE TABLE workflow_rules_new (
          id              INTEGER PRIMARY KEY AUTOINCREMENT,
          organization_id INTEGER,
          name            TEXT NOT NULL,
          trigger_type    TEXT NOT NULL CHECK (trigger_type IN ('lead_created','status_changed','followup_overdue','payment_overdue','inactive_days')),
          trigger_config  TEXT NOT NULL DEFAULT '{}',
          action_type     TEXT NOT NULL CHECK (action_type IN ('create_task','create_followup','change_status','add_activity','show_notification')),
          action_config   TEXT NOT NULL DEFAULT '{}',
          is_enabled      INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0,1)),
          is_default      INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
          last_run_at     TEXT,
          created_at      TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, name)
        );
        INSERT INTO workflow_rules_new (id, organization_id, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default, last_run_at, created_at)
        SELECT id, ${wfOrgExpr}, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default, last_run_at, created_at FROM workflow_rules;
        DROP TABLE workflow_rules;
        ALTER TABLE workflow_rules_new RENAME TO workflow_rules;
      `);
    });
    await db.pragma('foreign_keys = ON');
  }

  // If a single organization exists and any legacy/orphaned rows have organization_id IS NULL,
  // attach them so redeployments never hide existing Excel-imported or manually added records.
  const orgRows = await db.all<{ id: number }>('SELECT id FROM organizations ORDER BY id ASC LIMIT 2');
  if (orgRows.length === 1) {
    const soleOrgId = orgRows[0].id;
    const backfillTables = [
      'clients',
      'projects',
      'payments',
      'followups',
      'meetings',
      'activities',
      'documents',
      'message_log',
      'deals',
      'tasks',
      'services',
      'invoices',
      'saved_reports',
      'workflow_notifications',
      'tickets',
      'email_log',
    ];
    for (const tbl of backfillTables) {
      await db.run(`UPDATE ${tbl} SET organization_id = ? WHERE organization_id IS NULL`, soleOrgId);
    }
  }

  // Per-organization duplicate WhatsApp prevention
  const orgWaIdx = await db.get<{ name?: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'ux_clients_org_whatsapp'"
  );
  if (!orgWaIdx?.name) {
    await db.exec(`
      DROP INDEX IF EXISTS ux_clients_whatsapp;
      DROP INDEX IF EXISTS ux_clients_agency_whatsapp;
      CREATE UNIQUE INDEX IF NOT EXISTS ux_clients_org_whatsapp
        ON clients(COALESCE(organization_id, 0), whatsapp)
        WHERE whatsapp IS NOT NULL AND archived = 0;
    `);
  }
}
