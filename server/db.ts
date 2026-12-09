import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'files');
export const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : path.join(DATA_DIR, 'crm.db');
export const SCHEMA_PATH = path.resolve(process.cwd(), 'schema.sql');
export const SEED_PATH = path.resolve(process.cwd(), 'seed.sql');

export interface DbRunResult {
  lastInsertRowid: number;
  changes: number;
}

export interface DbExecutor {
  get<T = any>(sql: string, ...params: any[]): Promise<T | undefined>;
  all<T = any>(sql: string, ...params: any[]): Promise<T[]>;
  run(sql: string, ...params: any[]): Promise<DbRunResult>;
  exec(sql: string): Promise<void>;
}

export const isTurso = Boolean(process.env.TURSO_DATABASE_URL);
export const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

let sqliteInstance: any = null;
let libsqlClient: any = null;
let txMutex: Promise<any> = Promise.resolve();
let initPromise: Promise<void> | null = null;

function sanitizeRemoteSql(sql: string): string {
  return sql.replace(/^\s*PRAGMA\s+journal_mode\s*=\s*\w+\s*;?\s*$/gim, '');
}

function normalizeRow(row: any): any {
  if (!row || typeof row !== 'object') return row;
  const out: Record<string, any> = {};
  for (const k of Object.keys(row)) {
    const v = row[k];
    out[k] = typeof v === 'bigint' ? Number(v) : v;
  }
  return out;
}

async function getSqlite() {
  if (sqliteInstance) return sqliteInstance;
  if (isServerless && !isTurso) {
    throw new Error(
      'Database not configured for Vercel: set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel Environment Variables.'
    );
  }
  if (!fs.existsSync(path.dirname(DB_PATH))) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const { default: Database } = await import('better-sqlite3');
  sqliteInstance = new Database(DB_PATH);
  sqliteInstance.pragma('journal_mode = WAL');
  sqliteInstance.pragma('foreign_keys = ON');
  return sqliteInstance;
}

async function getLibsql() {
  if (libsqlClient) return libsqlClient;
  const { createClient } = await import('@libsql/client');
  libsqlClient = createClient({
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  });
  return libsqlClient;
}

export const db: DbExecutor & {
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  pragma(sql: string): Promise<void>;
  close(): Promise<void>;
} = {
  async get<T = any>(sql: string, ...params: any[]): Promise<T | undefined> {
    if (isTurso) {
      const client = await getLibsql();
      const res = await client.execute({ sql, args: params });
      return res.rows[0] ? (normalizeRow(res.rows[0]) as T) : undefined;
    }
    const inst = await getSqlite();
    return inst.prepare(sql).get(...params) as T | undefined;
  },

  async all<T = any>(sql: string, ...params: any[]): Promise<T[]> {
    if (isTurso) {
      const client = await getLibsql();
      const res = await client.execute({ sql, args: params });
      return res.rows.map((r: any) => normalizeRow(r) as T);
    }
    const inst = await getSqlite();
    return inst.prepare(sql).all(...params) as T[];
  },

  async run(sql: string, ...params: any[]): Promise<DbRunResult> {
    if (isTurso) {
      const client = await getLibsql();
      const res = await client.execute({ sql, args: params });
      return {
        lastInsertRowid: Number(res.lastInsertRowid ?? 0),
        changes: Number(res.rowsAffected ?? 0),
      };
    }
    const inst = await getSqlite();
    const res = inst.prepare(sql).run(...params);
    return {
      lastInsertRowid: Number(res.lastInsertRowid ?? 0),
      changes: Number(res.changes ?? 0),
    };
  },

  async exec(sql: string): Promise<void> {
    if (isTurso) {
      const client = await getLibsql();
      const cleaned = sanitizeRemoteSql(sql).trim();
      if (cleaned) await client.executeMultiple(cleaned);
      return;
    }
    const inst = await getSqlite();
    inst.exec(sql);
  },

  async pragma(sql: string): Promise<void> {
    if (isTurso) return;
    const inst = await getSqlite();
    inst.pragma(sql);
  },

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    if (isTurso) {
      const client = await getLibsql();
      const tx = await client.transaction('write');
      const wrapped: DbExecutor = {
        async get(sql, ...params) {
          const res = await tx.execute({ sql, args: params });
          return res.rows[0] ? normalizeRow(res.rows[0]) : undefined;
        },
        async all(sql, ...params) {
          const res = await tx.execute({ sql, args: params });
          return res.rows.map((r: any) => normalizeRow(r));
        },
        async run(sql, ...params) {
          const res = await tx.execute({ sql, args: params });
          return {
            lastInsertRowid: Number(res.lastInsertRowid ?? 0),
            changes: Number(res.rowsAffected ?? 0),
          };
        },
        async exec(sql) {
          const cleaned = sanitizeRemoteSql(sql).trim();
          if (cleaned) await tx.executeMultiple(cleaned);
        },
      };
      try {
        const result = await fn(wrapped);
        await tx.commit();
        return result;
      } catch (err) {
        try {
          await tx.rollback();
        } catch {
          // ignore
        }
        throw err;
      }
    }

    const inst = await getSqlite();
    const run = async () => {
      inst.exec('BEGIN IMMEDIATE');
      const wrapped: DbExecutor = {
        async get(sql, ...params) {
          return inst.prepare(sql).get(...params);
        },
        async all(sql, ...params) {
          return inst.prepare(sql).all(...params);
        },
        async run(sql, ...params) {
          const res = inst.prepare(sql).run(...params);
          return {
            lastInsertRowid: Number(res.lastInsertRowid ?? 0),
            changes: Number(res.changes ?? 0),
          };
        },
        async exec(sql) {
          inst.exec(sql);
        },
      };
      try {
        const result = await fn(wrapped);
        inst.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          inst.exec('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      }
    };

    const next = txMutex.then(run, run);
    txMutex = next.catch(() => {});
    return next;
  },

  async close(): Promise<void> {
    if (sqliteInstance) {
      try {
        sqliteInstance.close();
      } catch {
        // ignore
      }
      sqliteInstance = null;
    }
    if (libsqlClient) {
      try {
        libsqlClient.close();
      } catch {
        // ignore
      }
      libsqlClient = null;
    }
  },
};

export async function reopenDatabase() {
  await db.close();
  initPromise = null;
  if (!isTurso && !isServerless) {
    await getSqlite();
  }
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

export async function initDatabase() {
  const { runMigrations } = await import('./migrations.js');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  await db.exec(schemaSql);
  await runMigrations();

  // Create first super_admin on first run if no users exist
  const countRow = await db.get<{ c: number }>('SELECT COUNT(*) as c FROM users');
  if ((countRow?.c || 0) === 0) {
    await db.run(
      'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)',
      'Ashish Kumar',
      'admin@clientkhata.local',
      hashPassword('admin123'),
      'super_admin'
    );
  }

  // Ensure default settings + templates exist
  const tplRow = await db.get<{ c: number }>('SELECT COUNT(*) as c FROM templates');
  if ((tplRow?.c || 0) === 0) {
    await db.exec(`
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

export function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = initDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function runSeedSql() {
  const seedSql = fs.readFileSync(SEED_PATH, 'utf8');
  await db.exec(seedSql);
}
