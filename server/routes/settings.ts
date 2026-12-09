import { Router } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { db, DB_PATH, reopenDatabase, initDatabase, isTurso, isServerless } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });
const router = Router();

function getLocalLanUrls(): string[] {
  const port = Number(process.env.PORT || 3001);
  const certFile = process.env.SSL_CERT_FILE || path.resolve(process.cwd(), 'certs', 'localhost.pem');
  const keyFile = process.env.SSL_KEY_FILE || path.resolve(process.cwd(), 'certs', 'localhost-key.pem');
  const proto = fs.existsSync(certFile) && fs.existsSync(keyFile) ? 'https' : 'http';
  const urls: string[] = [];
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const info of ifaces || []) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`${proto}://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM organization_settings WHERE organization_id = ? AND key NOT LIKE '\\_%' ESCAPE '\\'",
    organizationId
  );
  const settings: Record<string, string> = {};
  const isAdmin = req.user?.role === 'admin';
  for (const r of rows) {
    if (r.key === 'smtp_pass' && !isAdmin) continue;
    settings[r.key] = r.value || '';
  }
  if (!settings.company_name && req.user?.organization_name) {
    settings.company_name = req.user.organization_name;
  }
  const statuses = await db.all(
    'SELECT * FROM statuses WHERE organization_id IS NULL OR organization_id = ? ORDER BY sort_order ASC, id ASC',
    organizationId
  );
  const lanRow = await db.get<{ value?: string }>("SELECT value FROM settings WHERE key = '_lan_access_enabled'");
  const certFile = process.env.SSL_CERT_FILE || path.resolve(process.cwd(), 'certs', 'localhost.pem');
  const keyFile = process.env.SSL_KEY_FILE || path.resolve(process.cwd(), 'certs', 'localhost-key.pem');
  const lanAccessEnabled = process.env.HOST === '0.0.0.0' || lanRow?.value === 'true';

  res.json({
    settings,
    statuses,
    network: {
      lanAccessEnabled,
      bindHost: lanAccessEnabled ? '0.0.0.0' : '127.0.0.1',
      lanUrls: getLocalLanUrls(),
      httpsReady: fs.existsSync(certFile) && fs.existsSync(keyFile),
    },
  });
});

router.put('/network', requireAuth, requireRole('admin'), async (req, res) => {
  const enabled = Boolean(req.body?.lanAccessEnabled);
  await db.run(
    "INSERT INTO settings (key, value) VALUES ('_lan_access_enabled', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    enabled ? 'true' : 'false'
  );
  res.json({
    ok: true,
    lanAccessEnabled: enabled,
    message: enabled
      ? 'LAN access enabled. Restart the local server to bind to 0.0.0.0 (use HTTPS via mkcert or Tailscale).'
      : 'Restricted to localhost (127.0.0.1). Restart the local server to apply.',
  });
});

router.put('/', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const updates = req.body?.settings || {};
  for (const [k, v] of Object.entries(updates)) {
    if (k.startsWith('_')) continue;
    const val = typeof v === 'string' ? v : JSON.stringify(v);
    await db.run(
      'INSERT INTO organization_settings (organization_id, key, value) VALUES (?, ?, ?) ON CONFLICT(organization_id, key) DO UPDATE SET value = excluded.value',
      organizationId,
      k,
      val
    );
    if (k === 'company_name' && String(val).trim()) {
      await db.run('UPDATE organizations SET name = ? WHERE id = ?', String(val).trim(), organizationId);
    }
  }
  res.json({ ok: true });
});

router.post('/statuses', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const { name, is_closed } = req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Status name is required' });
    return;
  }
  const cleanName = String(name).trim();
  const existing = await db.get(
    'SELECT id FROM statuses WHERE LOWER(name) = LOWER(?) AND (organization_id IS NULL OR organization_id = ?)',
    cleanName,
    organizationId
  );
  if (existing) {
    res.status(409).json({ error: 'Status with this name already exists' });
    return;
  }
  const maxRow = await db.get<any>(
    'SELECT COALESCE(MAX(sort_order), 0) as m FROM statuses WHERE organization_id IS NULL OR organization_id = ?',
    organizationId
  );
  try {
    const result = await db.run(
      'INSERT INTO statuses (organization_id, name, sort_order, is_closed) VALUES (?, ?, ?, ?)',
      organizationId,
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
  const organizationId = req.user!.organization_id;
  if (isTurso || isServerless) {
    const orgTables = ['clients', 'projects', 'payments', 'followups', 'meetings', 'deals', 'tasks', 'services', 'invoices', 'tickets', 'workflow_rules', 'email_templates', 'saved_reports', 'notifications'];
    const dump: Record<string, any[]> = {};
    dump.organization_settings = await db.all('SELECT * FROM organization_settings WHERE organization_id = ?', organizationId);
    dump.statuses = await db.all('SELECT * FROM statuses WHERE organization_id IS NULL OR organization_id = ?', organizationId);
    dump.invoice_items = await db.all(
      'SELECT ii.* FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE i.organization_id = ?',
      organizationId
    );
    for (const t of orgTables) {
      try {
        dump[t] = await db.all(`SELECT * FROM ${t} WHERE organization_id = ?`, organizationId);
      } catch {
        dump[t] = [];
      }
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="clientkhata-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), organizationId, tables: dump }, null, 2));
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

// Portable JSON backup & import for Desktop <-> Mobile (Capacitor/PWA) offline exchange
router.get('/portable-export', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const tables = [
    'clients',
    'projects',
    'payments',
    'followups',
    'meetings',
    'deals',
    'tasks',
    'services',
    'invoices',
    'tickets',
    'workflow_rules',
    'email_templates',
    'saved_reports',
    'notifications',
  ];
  const dump: Record<string, any[]> = {};
  dump.organization_settings = await db.all('SELECT key, value FROM organization_settings WHERE organization_id = ?', organizationId);
  dump.invoice_items = await db.all(
    'SELECT ii.* FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE i.organization_id = ?',
    organizationId
  );
  for (const t of tables) {
    try {
      dump[t] = await db.all(`SELECT * FROM ${t} WHERE organization_id = ?`, organizationId);
    } catch {
      dump[t] = [];
    }
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="clientkhata-portable-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.send(
    JSON.stringify(
      {
        version: '2.2',
        exportedAt: new Date().toISOString(),
        organizationId,
        organizationName: req.user!.organization_name,
        tables: dump,
      },
      null,
      2
    )
  );
});

router.post('/portable-import', requireAuth, requireRole('admin'), upload.single('file'), async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  let payload: any = req.body;
  if (req.file) {
    try {
      payload = JSON.parse(req.file.buffer.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Invalid JSON backup file' });
      return;
    }
  }
  const tables = payload?.tables;
  if (!tables || typeof tables !== 'object') {
    res.status(400).json({ error: 'Invalid portable backup structure (missing tables)' });
    return;
  }

  let importedClients = 0;
  let skippedClients = 0;

  await db.transaction(async (tx) => {
    const clients = Array.isArray(tables.clients) ? tables.clients : [];
    const clientMap = new Map<number, number>();
    for (const c of clients) {
      if (!c?.name) continue;
      const existing = c.whatsapp
        ? await tx.get<{ id: number }>('SELECT id FROM clients WHERE organization_id = ? AND whatsapp = ? AND archived = 0', organizationId, c.whatsapp)
        : await tx.get<{ id: number }>('SELECT id FROM clients WHERE organization_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?))', organizationId, c.name);
      if (existing) {
        if (c.id) clientMap.set(Number(c.id), existing.id);
        skippedClients++;
        continue;
      }
      const resC = await tx.run(
        `INSERT INTO clients (organization_id, name, business_name, contact_person, phone, whatsapp, email, address, city, source, category, service_required, status_id, next_followup_date, notes, deal_value, probability, lost_reason, custom_data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        organizationId,
        c.name,
        c.business_name || null,
        c.contact_person || null,
        c.phone || null,
        c.whatsapp || null,
        c.email || null,
        c.address || null,
        c.city || null,
        c.source || 'Other',
        c.category || null,
        c.service_required || null,
        Number(c.status_id || 1),
        c.next_followup_date || null,
        c.notes || null,
        Number(c.deal_value || 0),
        Number(c.probability || 50),
        c.lost_reason || null,
        c.custom_data || '{}'
      );
      if (c.id) clientMap.set(Number(c.id), resC.lastInsertRowid);
      importedClients++;
    }

    const projects = Array.isArray(tables.projects) ? tables.projects : [];
    const projectMap = new Map<number, number>();
    for (const p of projects) {
      const mappedClientId = clientMap.get(Number(p.client_id));
      if (!mappedClientId || !p?.name) continue;
      const existingP = await tx.get<{ id: number }>(
        'SELECT id FROM projects WHERE organization_id = ? AND client_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?))',
        organizationId,
        mappedClientId,
        p.name
      );
      if (existingP) {
        if (p.id) projectMap.set(Number(p.id), existingP.id);
        continue;
      }
      const resP = await tx.run(
        `INSERT INTO projects (organization_id, client_id, name, description, status, progress, start_date, deadline, budget, payment_due_date, deliverables, internal_notes, custom_data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        organizationId,
        mappedClientId,
        p.name,
        p.description || null,
        p.status || 'In Progress',
        Number(p.progress || 0),
        p.start_date || null,
        p.deadline || null,
        Number(p.budget || 0),
        p.payment_due_date || null,
        p.deliverables || null,
        p.internal_notes || null,
        p.custom_data || '{}'
      );
      if (p.id) projectMap.set(Number(p.id), resP.lastInsertRowid);
    }

    const payments = Array.isArray(tables.payments) ? tables.payments : [];
    for (const pay of payments) {
      const mappedProj = projectMap.get(Number(pay.project_id));
      if (!mappedProj || !pay?.amount) continue;
      const dup = await tx.get(
        'SELECT id FROM payments WHERE organization_id = ? AND project_id = ? AND amount = ? AND COALESCE(paid_on, "") = COALESCE(?, "")',
        organizationId,
        mappedProj,
        Number(pay.amount),
        pay.paid_on || null
      );
      if (dup) continue;
      await tx.run(
        'INSERT INTO payments (organization_id, project_id, amount, paid_on, method, kind, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
        organizationId,
        mappedProj,
        Number(pay.amount),
        pay.paid_on || null,
        pay.method || 'UPI',
        pay.kind || 'payment',
        pay.note || 'Portable import'
      );
    }
  });

  res.json({ ok: true, importedClients, skippedClients });
});

export default router;
