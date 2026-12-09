import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const { client_id = '', status = '', priority = '', assigned_to = '', search = '' } =
    req.query as Record<string, string>;
  const where: string[] = ['1=1'];
  const params: any[] = [];

  if (client_id) {
    where.push('t.client_id = ?');
    params.push(Number(client_id));
  }
  if (status) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (priority) {
    where.push('t.priority = ?');
    params.push(priority);
  }
  if (assigned_to) {
    where.push('t.assigned_to = ?');
    params.push(Number(assigned_to));
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(t.subject LIKE ? OR t.code LIKE ? OR t.description LIKE ? OR c.name LIKE ?)');
    params.push(q, q, q, q);
  }

  const tickets = db
    .prepare(
      `SELECT t.*, c.name AS client_name, c.code AS client_code, c.business_name,
              u.name AS assigned_name
       FROM tickets t
       JOIN clients c ON c.id = t.client_id
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY
         CASE WHEN t.status IN ('Resolved','Closed') THEN 1 ELSE 0 END ASC,
         t.id DESC`
    )
    .all(...params);

  res.json({ tickets });
});

router.post('/', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.client_id || !b.subject || !String(b.subject).trim()) {
    res.status(400).json({ error: 'Client and Subject are required' });
    return;
  }

  const status = b.status || 'Open';
  const resolvedDate =
    b.resolved_date || (status === 'Resolved' || status === 'Closed' ? new Date().toISOString().slice(0, 10) : null);

  const result = db
    .prepare(
      `INSERT INTO tickets (client_id, subject, description, priority, status, assigned_to, resolved_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(b.client_id),
      String(b.subject).trim(),
      b.description || null,
      b.priority || 'Medium',
      status,
      b.assigned_to ? Number(b.assigned_to) : req.user?.id || null,
      resolvedDate
    );

  const ticketId = Number(result.lastInsertRowid);
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as any;

  db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
    Number(b.client_id),
    'Note',
    `Ticket ${ticket.code} opened (${b.priority || 'Medium'}): ${String(b.subject).trim()}`,
    req.user?.id || null
  );

  res.status(201).json({ ticket });
});

router.patch('/:id', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const b = req.body || {};
  const nextStatus = b.status ?? existing.status;
  let resolvedDate = b.resolved_date !== undefined ? b.resolved_date || null : existing.resolved_date;
  if ((nextStatus === 'Resolved' || nextStatus === 'Closed') && !resolvedDate) {
    resolvedDate = new Date().toISOString().slice(0, 10);
  } else if (nextStatus !== 'Resolved' && nextStatus !== 'Closed' && b.status !== undefined) {
    resolvedDate = null;
  }

  db.prepare(
    `UPDATE tickets SET
      subject = ?, description = ?, priority = ?, status = ?, assigned_to = ?, resolved_date = ?
     WHERE id = ?`
  ).run(
    b.subject !== undefined ? String(b.subject).trim() : existing.subject,
    b.description !== undefined ? b.description || null : existing.description,
    b.priority ?? existing.priority,
    nextStatus,
    b.assigned_to !== undefined ? (b.assigned_to ? Number(b.assigned_to) : null) : existing.assigned_to,
    resolvedDate,
    id
  );

  if (nextStatus !== existing.status) {
    db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
      existing.client_id,
      'Status Changed',
      `Ticket ${existing.code} marked ${nextStatus}`,
      req.user?.id || null
    );
  }

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('member'), (req, res) => {
  db.prepare('DELETE FROM tickets WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

export default router;
