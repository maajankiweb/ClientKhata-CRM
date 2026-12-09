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
        UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Completed Client')
          WHERE id = NEW.client_id
            AND NOT EXISTS (SELECT 1 FROM projects WHERE client_id = NEW.client_id AND id <> NEW.id
                            AND status NOT IN ('Completed','Cancelled'));
        INSERT INTO activities (client_id, project_id, type, text)
          VALUES (NEW.client_id, NEW.id, 'Project Completed', NEW.name);
      END;

      CREATE TRIGGER IF NOT EXISTS trg_project_reopened AFTER UPDATE OF status ON projects
      WHEN OLD.status = 'Completed' AND NEW.status <> 'Completed'
      BEGIN
        UPDATE projects SET completed_date = NULL WHERE id = NEW.id;
        UPDATE clients SET status_id = (SELECT id FROM statuses WHERE name = 'Active Client') WHERE id = NEW.client_id;
        INSERT INTO activities (client_id, project_id, type, text)
          VALUES (NEW.client_id, NEW.id, 'Status Changed', 'Project reopened: ' || NEW.name);
      END;

      CREATE TRIGGER IF NOT EXISTS trg_payment_logged AFTER INSERT ON payments
      BEGIN
        INSERT INTO activities (client_id, project_id, type, text)
          SELECT client_id, id, 'Payment Received', 'Rs ' || NEW.amount || ' for ' || name FROM projects WHERE id = NEW.project_id;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_meeting_followup AFTER INSERT ON meetings
      WHEN NEW.next_followup_date IS NOT NULL AND NEW.client_id IS NOT NULL
      BEGIN
        INSERT INTO followups (client_id, due_date, next_action, note)
          VALUES (NEW.client_id, NEW.next_followup_date, NEW.next_action, 'From meeting on ' || NEW.meeting_date);
        UPDATE clients SET next_followup_date = NEW.next_followup_date, last_contact_date = NEW.meeting_date WHERE id = NEW.client_id;
        INSERT INTO activities (client_id, type, text) VALUES (NEW.client_id, 'Personal Meeting', NEW.discussion_summary);
      END;
    `);
  });
  await db.pragma('foreign_keys = ON');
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

  if (!fs.existsSync(MIGRATIONS_DIR)) return;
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
