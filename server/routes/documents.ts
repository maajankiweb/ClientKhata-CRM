import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { db, UPLOADS_DIR } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } });
const router = Router();

router.get('/', requireAuth, (req, res) => {
  const { clientId = '', projectId = '', kind = '' } = req.query as Record<string, string>;
  const where: string[] = ['1=1'];
  const params: any[] = [];
  if (clientId) {
    where.push('d.client_id = ?');
    params.push(Number(clientId));
  }
  if (projectId) {
    where.push('d.project_id = ?');
    params.push(Number(projectId));
  }
  if (kind) {
    where.push('d.kind = ?');
    params.push(kind);
  }

  const documents = db
    .prepare(
      `SELECT d.*, c.name AS client_name, c.code AS client_code, p.name AS project_name
       FROM documents d
       LEFT JOIN clients c ON c.id = d.client_id
       LEFT JOIN projects p ON p.id = d.project_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.id DESC`
    )
    .all(...params);

  res.json({ documents });
});

router.post('/', requireAuth, requireRole('member'), upload.single('file'), (req: AuthRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File is required' });
    return;
  }

  const b = req.body || {};
  const storedPath = `data/files/${req.file.filename}`;
  const kind = b.kind || 'Other';

  const result = db
    .prepare(
      'INSERT INTO documents (client_id, project_id, kind, filename, stored_path, mime_type, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      b.client_id ? Number(b.client_id) : null,
      b.project_id ? Number(b.project_id) : null,
      kind,
      req.file.originalname,
      storedPath,
      req.file.mimetype,
      req.file.size
    );

  if (b.client_id) {
    db.prepare('INSERT INTO activities (client_id, project_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)').run(
      Number(b.client_id),
      b.project_id ? Number(b.project_id) : null,
      kind === 'Report' ? 'Report Delivered' : 'Note',
      `Uploaded ${kind}: ${req.file.originalname}`,
      req.user?.id || null
    );
  }

  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.delete('/:id', requireAuth, requireRole('manager'), (req, res) => {
  const id = String(req.params.id);
  const doc = db.prepare('SELECT stored_path FROM documents WHERE id = ?').get(id) as any;
  if (doc?.stored_path) {
    const filePath = path.resolve(process.cwd(), doc.stored_path);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  res.json({ ok: true });
});

export default router;
