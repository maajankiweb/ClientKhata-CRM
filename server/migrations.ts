import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

function ensureColumn(db: Database.Database, table: string, column: string, definition: string) {
  if (!hasColumn(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function relaxActivitiesTypeCheckIfNeeded(db: Database.Database) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'activities'")
    .get() as { sql?: string } | undefined;
  if (!row?.sql || !row.sql.includes('CHECK')) return;

  db.pragma('foreign_keys = OFF');
  const tx = db.transaction(() => {
    db.exec(`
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
  tx();
  db.pragma('foreign_keys = ON');
}

export function runMigrations(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id         TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe incremental column additions for existing databases
  ensureColumn(db, 'clients', 'deal_value', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'clients', 'expected_close_date', 'TEXT');
  ensureColumn(db, 'clients', 'probability', 'INTEGER NOT NULL DEFAULT 20');
  ensureColumn(db, 'clients', 'lost_reason', 'TEXT');
  ensureColumn(db, 'clients', 'custom_data', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn(db, 'projects', 'custom_data', "TEXT NOT NULL DEFAULT '{}'");

  relaxActivitiesTypeCheckIfNeeded(db);

  if (!fs.existsSync(MIGRATIONS_DIR)) return;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const checkStmt = db.prepare('SELECT 1 FROM schema_migrations WHERE id = ?');
  const markStmt = db.prepare('INSERT INTO schema_migrations (id) VALUES (?)');

  for (const file of files) {
    if (checkStmt.get(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const apply = db.transaction(() => {
      db.exec(sql);
      markStmt.run(file);
    });
    apply();
  }
}
