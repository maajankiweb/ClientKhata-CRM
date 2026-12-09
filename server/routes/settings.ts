import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db, DB_PATH, reopenDatabase, initDatabase, isTurso, isServerless } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });
const router = Router();

router.get('/', requireAuth, async (req: any, res) => {
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'"
  );
  const settings: Record<string, string> = {};
  const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
  for (const r of rows) {
    if (r.key === 'smtp_pass' && !isAdmin) continue;
    settings[r.key] = r.value || '';
  }
  const statuses = await db.all('SELECT * FROM statuses ORDER BY sort_order ASC, id ASC');
  res.json({ settings, statuses });
});

router.put('/', requireAuth, requireRole('admin'), async (req, res) => {
  const updates = req.body?.settings || {};
  for (const [k, v] of Object.entries(updates)) {
    if (k.startsWith('_')) continue;
    await db.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      k,
      typeof v === 'string' ? v : JSON.stringify(v)
    );
  }
  res.json({ ok: true });
});

router.post('/statuses', requireAuth, requireRole('admin'), async (req, res) => {
  const { name, is_closed } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Status name is required' });
    return;
  }
  const maxRow = await db.get<any>('SELECT COALESCE(MAX(sort_order), 0) as m FROM statuses');
  const result = await db.run(
    'INSERT INTO statuses (name, sort_order, is_closed) VALUES (?, ?, ?)',
    String(name).trim(),
    Number(maxRow?.m || 0) + 1,
    is_closed ? 1 : 0
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

router.get('/backup', requireAuth, requireRole('admin'), async (_req, res) => {
  if (isTurso || isServerless) {
    const tables = ['settings', 'statuses', 'clients', 'projects', 'payments', 'followups', 'meetings', 'deals', 'tasks', 'services', 'invoices', 'invoice_items', 'tickets', 'workflow_rules', 'email_templates', 'saved_reports'];
    const dump: Record<string, any[]> = {};
    for (const t of tables) {
      try {
        dump[t] = await db.all(`SELECT * FROM ${t}`);
      } catch {
        dump[t] = [];
      }
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="clientkhata-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), tables: dump }, null, 2));
    return;
  }

  await db.pragma('wal_checkpoint(TRUNCATE)');
  if (!fs.existsSync(DB_PATH)) {
    res.status(404).json({ error: 'Database file not found' });
    return;
  }
  const backupDir = path.join(path.dirname(DB_PATH), 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  fs.copyFileSync(DB_PATH, path.join(backupDir, `clientkhata-backup-${stamp}.db`));

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="clientkhata-backup-${new Date().toISOString().slice(0, 10)}.db"`);
  fs.createReadStream(DB_PATH).pipe(res);
});

router.post('/restore', requireAuth, requireRole('admin'), upload.single('file'), async (req, res) => {
  if (isTurso || isServerless) {
    res.status(400).json({ error: 'Binary .db restore is only available on local self-hosted SQLite installs. Manage remote Turso backups via Turso CLI/Dashboard.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'SQLite .db backup file is required' });
    return;
  }
  if (req.file.buffer.subarray(0, 16).toString('utf8') !== 'SQLite format 3\0') {
    res.status(400).json({ error: 'Invalid SQLite database file' });
    return;
  }
  await db.close();
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(DB_PATH + suffix)) fs.unlinkSync(DB_PATH + suffix);
  }
  fs.writeFileSync(DB_PATH, req.file.buffer);
  await reopenDatabase();
  await initDatabase();
  res.json({ ok: true, message: 'Database restored successfully' });
});

export default router;
