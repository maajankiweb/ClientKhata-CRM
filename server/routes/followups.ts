import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const { bucket = '' } = req.query as Record<string, string>;
  const where = bucket ? 'WHERE vf.bucket = ?' : '';
  const params = bucket ? [bucket] : [];

  const rows = db
    .prepare(
      `SELECT vf.*, c.business_name, c.code AS client_code, c.phone
       FROM v_followups vf
       JOIN clients c ON c.id = vf.client_id
       ${where}
       ORDER BY
         CASE vf.bucket WHEN 'overdue' THEN 1 WHEN 'today' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END,
         vf.due_date ASC`
    )
    .all(...params);

  res.json({ followups: rows });
});

router.post('/', requireAuth, requireRole('member'), (req, res) => {
  const b = req.body || {};
  if (!b.client_id || !b.due_date) {
    res.status(400).json({ error: 'client_id and due_date are required' });
    return;
  }

  const result = db
    .prepare(
      'INSERT INTO followups (client_id, due_date, due_time, priority, status, next_action, note) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      Number(b.client_id),
      b.due_date,
      b.due_time || null,
      b.priority || 'Medium',
      'pending',
      b.next_action || null,
      b.note || null
    );

  db.prepare('UPDATE clients SET next_followup_date = ? WHERE id = ?').run(b.due_date, Number(b.client_id));
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.patch('/:id', requireAuth, requireRole('member'), (req, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM followups WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Follow-up not found' });
    return;
  }

  const b = req.body || {};
  const nextStatus = b.status ?? existing.status;
  const completedAt = nextStatus === 'completed' ? new Date().toISOString() : existing.completed_at;

  db.prepare(
    'UPDATE followups SET due_date = ?, due_time = ?, priority = ?, status = ?, next_action = ?, note = ?, completed_at = ? WHERE id = ?'
  ).run(
    b.due_date ?? existing.due_date,
    b.due_time !== undefined ? b.due_time : existing.due_time,
    b.priority ?? existing.priority,
    nextStatus,
    b.next_action !== undefined ? b.next_action : existing.next_action,
    b.note !== undefined ? b.note : existing.note,
    completedAt,
    id
  );

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('member'), (req, res) => {
  db.prepare('DELETE FROM followups WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

export default router;
