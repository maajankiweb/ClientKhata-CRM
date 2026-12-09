import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { validateRecordAgainstMetadata } from '../metadata.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const { status_id = '', client_id = '', search = '' } = req.query as Record<string, string>;
  const where: string[] = ['c.archived = 0'];
  const params: any[] = [];

  if (status_id) {
    where.push('d.status_id = ?');
    params.push(Number(status_id));
  }
  if (client_id) {
    where.push('d.client_id = ?');
    params.push(Number(client_id));
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(d.title LIKE ? OR d.service LIKE ? OR d.code LIKE ? OR c.name LIKE ? OR c.business_name LIKE ?)');
    params.push(q, q, q, q, q);
  }

  const deals = db
    .prepare(
      `SELECT d.*, c.name AS client_name, c.business_name, c.code AS client_code, c.whatsapp, c.phone,
              s.name AS status_name, s.is_closed, u.name AS assigned_name
       FROM deals d
       JOIN clients c ON c.id = d.client_id
       JOIN statuses s ON s.id = d.status_id
       LEFT JOIN users u ON u.id = d.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY d.id DESC`
    )
    .all(...params);

  const stageTotals = db
    .prepare(
      `SELECT s.id AS status_id, s.name AS status_name, s.sort_order, s.is_closed,
              COUNT(d.id) AS deal_count,
              COALESCE(SUM(d.deal_value), 0) AS total_value,
              COALESCE(SUM(ROUND(d.deal_value * d.probability / 100.0)), 0) AS weighted_value
       FROM statuses s
       LEFT JOIN deals d ON d.status_id = s.id
       GROUP BY s.id
       ORDER BY s.sort_order ASC, s.id ASC`
    )
    .all();

  res.json({ deals, stageTotals });
});

router.post('/', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const b = { status_id: 1, deal_value: 0, probability: 20, ...(req.body || {}) };
  const metaErr = validateRecordAgainstMetadata('deals', b, false);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const customDataJson = typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {});
  const result = db
    .prepare(
      `INSERT INTO deals (
        client_id, title, service, status_id, deal_value, expected_close_date,
        probability, lost_reason, next_followup_date, assigned_to, notes, custom_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(b.client_id),
      String(b.title).trim(),
      b.service || null,
      Number(b.status_id || 1),
      Math.max(0, Math.round(Number(b.deal_value || 0))),
      b.expected_close_date || null,
      b.probability !== undefined && b.probability !== '' ? Math.min(100, Math.max(0, Number(b.probability))) : 20,
      b.lost_reason || null,
      b.next_followup_date || null,
      b.assigned_to ? Number(b.assigned_to) : req.user?.id || null,
      b.notes || null,
      customDataJson
    );

  const dealId = Number(result.lastInsertRowid);
  const st = db.prepare('SELECT name FROM statuses WHERE id = ?').get(Number(b.status_id || 1)) as any;
  db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
    Number(b.client_id),
    'Status Changed',
    `New deal "${String(b.title).trim()}" created in ${st?.name || 'New Lead'} (₹${Math.round(Number(b.deal_value || 0)).toLocaleString('en-IN')})`,
    req.user?.id || null
  );

  const created = db
    .prepare(
      `SELECT d.*, c.name AS client_name, s.name AS status_name
       FROM deals d JOIN clients c ON c.id = d.client_id JOIN statuses s ON s.id = d.status_id
       WHERE d.id = ?`
    )
    .get(dealId);
  res.status(201).json({ deal: created });
});

router.patch('/:id', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM deals WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Deal not found' });
    return;
  }

  const b = req.body || {};
  const metaErr = validateRecordAgainstMetadata('deals', b, true);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const nextStatusId = b.status_id !== undefined ? Number(b.status_id) : existing.status_id;
  const customDataJson =
    b.custom_data !== undefined
      ? typeof b.custom_data === 'string'
        ? b.custom_data
        : JSON.stringify(b.custom_data || {})
      : existing.custom_data || '{}';

  db.prepare(
    `UPDATE deals SET
      client_id = ?, title = ?, service = ?, status_id = ?, deal_value = ?,
      expected_close_date = ?, probability = ?, lost_reason = ?, next_followup_date = ?,
      assigned_to = ?, notes = ?, custom_data = ?
     WHERE id = ?`
  ).run(
    b.client_id !== undefined ? Number(b.client_id) : existing.client_id,
    b.title !== undefined ? String(b.title).trim() : existing.title,
    b.service !== undefined ? b.service || null : existing.service,
    nextStatusId,
    b.deal_value !== undefined ? Math.max(0, Math.round(Number(b.deal_value || 0))) : existing.deal_value,
    b.expected_close_date !== undefined ? b.expected_close_date || null : existing.expected_close_date,
    b.probability !== undefined ? Math.min(100, Math.max(0, Number(b.probability))) : existing.probability,
    b.lost_reason !== undefined ? b.lost_reason || null : existing.lost_reason,
    b.next_followup_date !== undefined ? b.next_followup_date || null : existing.next_followup_date,
    b.assigned_to !== undefined ? (b.assigned_to ? Number(b.assigned_to) : null) : existing.assigned_to,
    b.notes !== undefined ? b.notes || null : existing.notes,
    customDataJson,
    id
  );

  if (nextStatusId !== existing.status_id) {
    const oldSt = db.prepare('SELECT name FROM statuses WHERE id = ?').get(existing.status_id) as any;
    const newSt = db.prepare('SELECT name FROM statuses WHERE id = ?').get(nextStatusId) as any;
    const reasonSuffix = b.lost_reason ? ` (Reason: ${b.lost_reason})` : '';
    db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
      existing.client_id,
      'Status Changed',
      `Deal "${existing.title}" moved from ${oldSt?.name || existing.status_id} to ${newSt?.name || nextStatusId}${reasonSuffix}`,
      req.user?.id || null
    );
  }

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('member'), (req, res) => {
  db.prepare('DELETE FROM deals WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

export default router;
