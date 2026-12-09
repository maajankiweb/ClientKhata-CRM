import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { db, isServerless, isTurso, UPLOADS_DIR } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: isServerless || isTurso ? 4 * 1024 * 1024 : 25 * 1024 * 1024 },
});
const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const { clientId = '', projectId = '', kind = '' } = req.query as Record<string, string>;
  const where: string[] = ['d.organization_id = ?'];
  const params: any[] = [organizationId];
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

  const documents = await db.all(
    `SELECT d.*, c.name AS client_name, c.code AS client_code, p.name AS project_name
     FROM documents d
     LEFT JOIN clients c ON c.id = d.client_id
     LEFT JOIN projects p ON p.id = d.project_id
     WHERE ${where.join(' AND ')}
     ORDER BY d.id DESC`,
    ...params
  );

  res.json({ documents });
});

router.post('/', requireAuth, requireRole('member'), upload.single('file'), async (req: AuthRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File is required' });
    return;
  }

  const organizationId = req.user!.organization_id;
  const b = req.body || {};
  const ext = path.extname(req.file.originalname);
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const storedPath = `data/files/${safeName}`;
  const kind = b.kind || 'Other';

  if (isTurso || isServerless) {
    await db.run(
      'INSERT INTO document_blobs (stored_path, mime_type, data) VALUES (?, ?, ?)',
      storedPath,
      req.file.mimetype || 'application/octet-stream',
      req.file.buffer
    );
  } else {
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS_DIR, safeName), req.file.buffer);
  }

  const result = await db.run(
    'INSERT INTO documents (organization_id, client_id, project_id, kind, filename, stored_path, mime_type, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    organizationId,
    b.client_id ? Number(b.client_id) : null,
    b.project_id ? Number(b.project_id) : null,
    kind,
    req.file.originalname,
    storedPath,
    req.file.mimetype,
    req.file.size
  );

  if (b.client_id) {
    await db.run(
      'INSERT INTO activities (organization_id, client_id, project_id, type, text, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      organizationId,
      Number(b.client_id),
      b.project_id ? Number(b.project_id) : null,
      kind === 'Report' ? 'Report Delivered' : 'Note',
      `Uploaded ${kind}: ${req.file.originalname}`,
      req.user?.id || null
    );
  }

  res.status(201).json({ id: result.lastInsertRowid });
});

router.delete('/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const organizationId = req.user!.organization_id;
  const doc = await db.get<any>('SELECT stored_path FROM documents WHERE id = ? AND organization_id = ?', id, organizationId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  if (doc.stored_path) {
    await db.run('DELETE FROM document_blobs WHERE stored_path = ?', doc.stored_path);
    if (!isServerless && !isTurso) {
      const filePath = path.resolve(process.cwd(), doc.stored_path);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  }
  await db.run('DELETE FROM documents WHERE id = ? AND organization_id = ?', id, organizationId);
  res.json({ ok: true });
});

export default router;
