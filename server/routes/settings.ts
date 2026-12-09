import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db, DB_PATH, reopenDatabase, initDatabase } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });
const router = Router();

router.get('/', requireAuth, (req: any, res) => {
  const rows = db.prepare("SELECT key, value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'").all() as {
    key: string;
    value: string;
  }[];
  const settings: Record<string, string> = {};
  const isAdmin = req.user?.role === 'super_admin' || req.user?.role === 'admin';
  for (const r of rows) {
    if (r.key === 'smtp_pass' && !isAdmin) continue;
    settings[r.key] = r.value || '';
  }
  const statuses = db.prepare('SELECT * FROM statuses ORDER BY sort_order ASC, id ASC').all();
  res.json({ settings, statuses });
});

router.put('/', requireAuth, requireRole('admin'), (req, res) => {
  const updates = req.body?.settings || {};
  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of Object.entries(updates)) {
    if (k.startsWith('_')) continue;
    stmt.run(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  res.json({ ok: true });
});

router.post('/statuses', requireAuth, requireRole('admin'), (req, res) => {
  const { name, is_closed } = req.body || {};
  if (!name) {
    res.status(400).json({ error: 'Status name is required' });
    return;
  }
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM statuses').get() as any).m;
  const result = db
    .prepare('INSERT INTO statuses (name, sort_order, is_closed) VALUES (?, ?, ?)')
    .run(String(name).trim(), maxOrder + 1, is_closed ? 1 : 0);
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.get('/backup', requireAuth, requireRole('admin'), (_req, res) => {
  db.pragma('wal_checkpoint(TRUNCATE)');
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

router.post('/restore', requireAuth, requireRole('admin'), upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'SQLite .db backup file is required' });
    return;
  }
  if (req.file.buffer.subarray(0, 16).toString('utf8') !== 'SQLite format 3\0') {
    res.status(400).json({ error: 'Invalid SQLite database file' });
    return;
  }
  try {
    db.close();
  } catch {
    // ignore
  }
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(DB_PATH + suffix)) fs.unlinkSync(DB_PATH + suffix);
  }
  fs.writeFileSync(DB_PATH, req.file.buffer);
  reopenDatabase();
  initDatabase();
  res.json({ ok: true, message: 'Database restored successfully' });
});

export default router;
