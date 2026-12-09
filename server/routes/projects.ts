import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const { status = '', clientId = '', search = '', completedOnly = '' } = req.query as Record<string, string>;
  const where: string[] = ['1=1'];
  const params: any[] = [];

  if (completedOnly === '1') {
    where.push("p.status = 'Completed'");
  } else if (status) {
    where.push('p.status = ?');
    params.push(status);
  }
  if (clientId) {
    where.push('p.client_id = ?');
    params.push(Number(clientId));
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(p.name LIKE ? OR p.code LIKE ? OR c.name LIKE ? OR c.business_name LIKE ?)');
    params.push(q, q, q, q);
  }

  const rows = db
    .prepare(
      `SELECT p.*, c.name AS client_name, c.business_name, c.code AS client_code, c.whatsapp, c.phone,
              pf.received, pf.due, pf.payment_status
       FROM projects p
       JOIN clients c ON c.id = p.client_id
       LEFT JOIN v_project_finance pf ON pf.project_id = p.id
       WHERE ${where.join(' AND ')}
       ORDER BY p.id DESC`
    )
    .all(...params);

  res.json({ projects: rows });
});

router.post('/', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.name || !b.client_id) {
    res.status(400).json({ error: 'Project name and client_id are required' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO projects (
        client_id, name, description, status, progress, start_date, deadline,
        budget, payment_due_date, assigned_to, deliverables, internal_notes, client_feedback, custom_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(b.client_id),
      b.name,
      b.description || null,
      b.status || 'Not Started',
      Number(b.progress || 0),
      b.start_date || null,
      b.deadline || null,
      Math.max(0, Math.round(Number(b.budget || 0))),
      b.payment_due_date || null,
      b.assigned_to ? Number(b.assigned_to) : req.user?.id || null,
      b.deliverables || null,
      b.internal_notes || null,
      b.client_feedback || null,
      typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {})
    );

  const projectId = Number(result.lastInsertRowid);
  db.prepare('INSERT INTO activities (client_id, project_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)').run(
    Number(b.client_id),
    projectId,
    'Project Started',
    `Created project: ${b.name}`,
    req.user?.id || null
  );

  res.status(201).json({ id: projectId });
});

router.patch('/:id', requireAuth, requireRole('member'), (req, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const b = req.body || {};
  const customDataJson =
    b.custom_data !== undefined
      ? typeof b.custom_data === 'string'
        ? b.custom_data
        : JSON.stringify(b.custom_data || {})
      : existing.custom_data || '{}';
  db.prepare(
    `UPDATE projects SET
      name = ?, description = ?, status = ?, progress = ?, start_date = ?, deadline = ?,
      budget = ?, payment_due_date = ?, deliverables = ?, internal_notes = ?, client_feedback = ?, custom_data = ?
     WHERE id = ?`
  ).run(
    b.name ?? existing.name,
    b.description !== undefined ? b.description : existing.description,
    b.status ?? existing.status,
    b.progress !== undefined ? Number(b.progress) : existing.progress,
    b.start_date !== undefined ? b.start_date || null : existing.start_date,
    b.deadline !== undefined ? b.deadline || null : existing.deadline,
    b.budget !== undefined ? Math.max(0, Math.round(Number(b.budget))) : existing.budget,
    b.payment_due_date !== undefined ? b.payment_due_date || null : existing.payment_due_date,
    b.deliverables !== undefined ? b.deliverables : existing.deliverables,
    b.internal_notes !== undefined ? b.internal_notes : existing.internal_notes,
    b.client_feedback !== undefined ? b.client_feedback : existing.client_feedback,
    customDataJson,
    id
  );

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('manager'), (req, res) => {
  try {
    db.prepare('DELETE FROM projects WHERE id = ?').run(String(req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Cannot delete project with recorded payments.' });
  }
});

export default router;
