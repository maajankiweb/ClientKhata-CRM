import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const { bucket = '' } = req.query as Record<string, string>;
  const where = bucket ? 'WHERE c.agency_id = ? AND vf.bucket = ?' : 'WHERE c.agency_id = ?';
  const params = bucket ? [agencyId, bucket] : [agencyId];

  const rows = await db.all(
    `SELECT vf.*, c.business_name, c.code AS client_code, c.phone
     FROM v_followups vf
     JOIN clients c ON c.id = vf.client_id
     ${where}
     ORDER BY
       CASE vf.bucket WHEN 'overdue' THEN 1 WHEN 'today' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END,
       vf.due_date ASC`,
    ...params
  );

  res.json({ followups: rows });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  const agencyId = req.user!.agency_id;
  if (!b.client_id || !b.due_date) {
    res.status(400).json({ error: 'client_id and due_date are required' });
    return;
  }

  const client = await db.get('SELECT id FROM clients WHERE id = ? AND agency_id = ?', Number(b.client_id), agencyId);
  if (!client) {
    res.status(404).json({ error: 'Client not found in your agency' });
    return;
  }

  const result = await db.run(
    'INSERT INTO followups (agency_id, client_id, due_date, due_time, priority, status, next_action, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    agencyId,
    Number(b.client_id),
    b.due_date,
    b.due_time || null,
    b.priority || 'Medium',
    'pending',
    b.next_action || null,
    b.note || null
  );

  await db.run('UPDATE clients SET next_followup_date = ? WHERE id = ? AND agency_id = ?', b.due_date, Number(b.client_id), agencyId);
  res.status(201).json({ id: result.lastInsertRowid });
});

router.patch('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const agencyId = req.user!.agency_id;
  const existing = await db.get<any>('SELECT * FROM followups WHERE id = ? AND agency_id = ?', id, agencyId);
  if (!existing) {
    res.status(404).json({ error: 'Follow-up not found' });
    return;
  }

  const b = req.body || {};
  const nextStatus = b.status ?? existing.status;
  const completedAt = nextStatus === 'completed' ? new Date().toISOString() : existing.completed_at;

  await db.run(
    'UPDATE followups SET due_date = ?, due_time = ?, priority = ?, status = ?, next_action = ?, note = ?, completed_at = ? WHERE id = ? AND agency_id = ?',
    b.due_date ?? existing.due_date,
    b.due_time !== undefined ? b.due_time : existing.due_time,
    b.priority ?? existing.priority,
    nextStatus,
    b.next_action !== undefined ? b.next_action : existing.next_action,
    b.note !== undefined ? b.note : existing.note,
    completedAt,
    id,
    agencyId
  );

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM followups WHERE id = ? AND agency_id = ?', String(req.params.id), req.user!.agency_id);
  res.json({ ok: true });
});

export default router;
