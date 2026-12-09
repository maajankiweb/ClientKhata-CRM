import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { runMigrations } from './migrations.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'files');
export const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : path.join(DATA_DIR, 'crm.db');
export const SCHEMA_PATH = path.resolve(process.cwd(), 'schema.sql');
export const SEED_PATH = path.resolve(process.cwd(), 'seed.sql');

if (!fs.existsSync(path.dirname(DB_PATH))) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function openDb(): Database.Database {
  const instance = new Database(DB_PATH);
  instance.pragma('journal_mode = WAL');
  instance.pragma('foreign_keys = ON');
  return instance;
}

export let db: Database.Database = openDb();

export function reopenDatabase() {
  try {
    db.close();
  } catch {
    // ignore
  }
  db = openDb();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

export function normalizePhone(val: any): string | null {
  if (!val) return null;
  const digits = String(val).replace(/[^\d]/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

export function initDatabase() {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  runMigrations(db);

  // Create first super_admin on first run if no users exist
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    db.prepare(
      'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)'
    ).run('Ashish Kumar', 'admin@clientkhata.local', hashPassword('admin123'), 'super_admin');
  }

  // Ensure Part 1 defaults (settings + templates) exist
  const tplCount = (db.prepare('SELECT COUNT(*) as c FROM templates').get() as { c: number }).c;
  if (tplCount === 0) {
    db.exec(`
      INSERT OR IGNORE INTO settings (key, value) VALUES
        ('company_name','My Agency'),
        ('currency','INR'),
        ('country_code','91'),
        ('backup_dir','backups'),
        ('followup_reengage_days','60');

      INSERT OR IGNORE INTO templates (name, category, body) VALUES
        ('New Lead Follow-up','New Lead','Hello {{Client Name}}, thank you for showing interest in our services. I wanted to follow up and check if you would like to discuss your requirements further.'),
        ('Meeting Follow-up','Interested Client','Hello {{Client Name}}, it was great meeting you. I wanted to reconnect regarding our discussion and see how we can move forward.'),
        ('Proposal Follow-up','Interested Client','Hello {{Client Name}}, I hope you had a chance to review the proposal we shared. Please let me know if you have any questions.'),
        ('Project Completion','Existing Client','Hello {{Client Name}}, your project has been successfully completed. Thank you for trusting us. We look forward to working with you again.'),
        ('Payment Reminder','Payment','Hello {{Client Name}}, this is a gentle reminder regarding the pending payment of {{Pending Amount}} for your project. Please let me know when we can expect the payment.');
    `);
  }
}

export function runSeedSql() {
  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  db.exec(seedSql);
}
