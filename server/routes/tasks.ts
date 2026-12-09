import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { validateRecordAgainstMetadata } from '../metadata.js';

const router = Router();

router.get('/', requireAuth, (req: AuthRequest, res) => {
  const { status = '', priority = '', mine = '', overdue = '', client_id = '', project_id = '', search = '' } =
    req.query as Record<string, string>;

  const where: string[] = ['1=1'];
  const params: any[] = [];

  if (status) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (priority) {
    where.push('t.priority = ?');
    params.push(priority);
  }
  if (mine === '1' && req.user) {
    where.push('t.assigned_to = ?');
    params.push(req.user.id);
  }
  if (overdue === '1') {
    where.push("t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now')");
  }
  if (client_id) {
    where.push('t.client_id = ?');
    params.push(Number(client_id));
  }
  if (project_id) {
    where.push('t.project_id = ?');
    params.push(Number(project_id));
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(t.title LIKE ? OR t.code LIKE ? OR t.description LIKE ? OR c.name LIKE ? OR p.name LIKE ?)');
    params.push(q, q, q, q, q);
  }

  const tasks = db
    .prepare(
      `SELECT t.*, c.name AS client_name, c.code AS client_code,
              p.name AS project_name, p.code AS project_code,
              u.name AS assigned_name,
              CASE WHEN t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now') THEN 1 ELSE 0 END AS is_overdue
       FROM tasks t
       LEFT JOIN clients c ON c.id = t.client_id
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY
         CASE WHEN t.status = 'Done' THEN 1 ELSE 0 END ASC,
         CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC,
         t.due_date ASC,
         t.id DESC`
    )
    .all(...params);

  res.json({ tasks });
});

router.post('/', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const b = { priority: 'Medium', status: 'Todo', ...(req.body || {}) };
  const metaErr = validateRecordAgainstMetadata('tasks', b, false);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const status = b.status || 'Todo';
  const completedAt = status === 'Done' ? new Date().toISOString() : null;
  const customDataJson = typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {});

  const result = db
    .prepare(
      `INSERT INTO tasks (
        title, description, due_date, priority, status, client_id, project_id, assigned_to, completed_at, custom_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(b.title).trim(),
      b.description || null,
      b.due_date || null,
      b.priority || 'Medium',
      status,
      b.client_id ? Number(b.client_id) : null,
      b.project_id ? Number(b.project_id) : null,
      b.assigned_to ? Number(b.assigned_to) : req.user?.id || null,
      completedAt,
      customDataJson
    );

  const taskId = Number(result.lastInsertRowid);
  if (b.client_id) {
    db.prepare('INSERT INTO activities (client_id, project_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)').run(
      Number(b.client_id),
      b.project_id ? Number(b.project_id) : null,
      'Note',
      `Task created: ${String(b.title).trim()}${b.due_date ? ` (Due ${b.due_date})` : ''}`,
      req.user?.id || null
    );
  }

  res.status(201).json({ id: taskId });
});

router.patch('/:id', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const b = req.body || {};
  const metaErr = validateRecordAgainstMetadata('tasks', b, true);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const nextStatus = b.status ?? existing.status;
  const completedAt =
    nextStatus === 'Done' && existing.status !== 'Done'
      ? new Date().toISOString()
      : nextStatus !== 'Done'
        ? null
        : existing.completed_at;
  const customDataJson =
    b.custom_data !== undefined
      ? typeof b.custom_data === 'string'
        ? b.custom_data
        : JSON.stringify(b.custom_data || {})
      : existing.custom_data || '{}';

  db.prepare(
    `UPDATE tasks SET
      title = ?, description = ?, due_date = ?, priority = ?, status = ?,
      client_id = ?, project_id = ?, assigned_to = ?, completed_at = ?, custom_data = ?
     WHERE id = ?`
  ).run(
    b.title !== undefined ? String(b.title).trim() : existing.title,
    b.description !== undefined ? b.description || null : existing.description,
    b.due_date !== undefined ? b.due_date || null : existing.due_date,
    b.priority ?? existing.priority,
    nextStatus,
    b.client_id !== undefined ? (b.client_id ? Number(b.client_id) : null) : existing.client_id,
    b.project_id !== undefined ? (b.project_id ? Number(b.project_id) : null) : existing.project_id,
    b.assigned_to !== undefined ? (b.assigned_to ? Number(b.assigned_to) : null) : existing.assigned_to,
    completedAt,
    customDataJson,
    id
  );

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('member'), (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

export default router;
