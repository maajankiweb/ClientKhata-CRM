import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db, DB_PATH, reopenDatabase, initDatabase, isTurso, isServerless } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });
const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM agency_settings WHERE agency_id = ? AND key NOT LIKE '\\_%' ESCAPE '\\'",
    agencyId
  );
  const settings: Record<string, string> = {};
  const isAdmin = req.user?.role === 'admin';
  for (const r of rows) {
    if (r.key === 'smtp_pass' && !isAdmin) continue;
    settings[r.key] = r.value || '';
  }
  if (!settings.company_name && req.user?.agency_name) {
    settings.company_name = req.user.agency_name;
  }
  const statuses = await db.all(
    'SELECT * FROM statuses WHERE agency_id IS NULL OR agency_id = ? ORDER BY sort_order ASC, id ASC',
    agencyId
  );
  res.json({ settings, statuses });
});

router.put('/', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const updates = req.body?.settings || {};
  for (const [k, v] of Object.entries(updates)) {
    if (k.startsWith('_')) continue;
    const val = typeof v === 'string' ? v : JSON.stringify(v);
    await db.run(
      'INSERT INTO agency_settings (agency_id, key, value) VALUES (?, ?, ?) ON CONFLICT(agency_id, key) DO UPDATE SET value = excluded.value',
      agencyId,
      k,
      val
    );
    if (k === 'company_name' && String(val).trim()) {
      await db.run('UPDATE agencies SET name = ? WHERE id = ?', String(val).trim(), agencyId);
    }
  }
  res.json({ ok: true });
});

router.post('/statuses', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const { name, is_closed } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Status name is required' });
    return;
  }
  const cleanName = String(name).trim();
  const existing = await db.get(
    'SELECT id FROM statuses WHERE LOWER(name) = LOWER(?) AND (agency_id IS NULL OR agency_id = ?)',
    cleanName,
    agencyId
  );
  if (existing) {
    res.status(409).json({ error: 'Status with this name already exists' });
    return;
  }
  const maxRow = await db.get<any>(
    'SELECT COALESCE(MAX(sort_order), 0) as m FROM statuses WHERE agency_id IS NULL OR agency_id = ?',
    agencyId
  );
  try {
    const result = await db.run(
      'INSERT INTO statuses (agency_id, name, sort_order, is_closed) VALUES (?, ?, ?, ?)',
      agencyId,
      cleanName,
      Number(maxRow?.m || 0) + 1,
      is_closed ? 1 : 0
    );
    res.status(201).json({ id: result.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'Status with this name already exists' });
  }
});

router.get('/backup', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  if (isTurso || isServerless) {
    const agencyTables = ['clients', 'projects', 'payments', 'followups', 'meetings', 'deals', 'tasks', 'services', 'invoices', 'tickets', 'workflow_rules', 'email_templates', 'saved_reports', 'notifications'];
    const dump: Record<string, any[]> = {};
    dump.agency_settings = await db.all('SELECT * FROM agency_settings WHERE agency_id = ?', agencyId);
    dump.statuses = await db.all('SELECT * FROM statuses WHERE agency_id IS NULL OR agency_id = ?', agencyId);
    dump.invoice_items = await db.all(
      'SELECT ii.* FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE i.agency_id = ?',
      agencyId
    );
    for (const t of agencyTables) {
      try {
        dump[t] = await db.all(`SELECT * FROM ${t} WHERE agency_id = ?`, agencyId);
      } catch {
        dump[t] = [];
      }
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="clientkhata-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), agencyId, tables: dump }, null, 2));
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
