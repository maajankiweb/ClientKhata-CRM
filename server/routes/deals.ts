import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { validateRecordAgainstMetadata } from '../metadata.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const { status_id = '', client_id = '', search = '' } = req.query as Record<string, string>;
  const where: string[] = ['d.agency_id = ?', 'c.archived = 0'];
  const params: any[] = [agencyId];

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

  const deals = await db.all(
    `SELECT d.*, c.name AS client_name, c.business_name, c.code AS client_code, c.whatsapp, c.phone,
            s.name AS status_name, s.is_closed, u.name AS assigned_name
     FROM deals d
     JOIN clients c ON c.id = d.client_id
     JOIN statuses s ON s.id = d.status_id
     LEFT JOIN users u ON u.id = d.assigned_to
     WHERE ${where.join(' AND ')}
     ORDER BY d.id DESC`,
    ...params
  );

  const stageTotals = await db.all(
    `SELECT s.id AS status_id, s.name AS status_name, s.sort_order, s.is_closed,
            COUNT(d.id) AS deal_count,
            COALESCE(SUM(d.deal_value), 0) AS total_value,
            COALESCE(SUM(ROUND(d.deal_value * d.probability / 100.0)), 0) AS weighted_value
     FROM statuses s
     LEFT JOIN deals d ON d.status_id = s.id AND d.agency_id = ?
     WHERE s.agency_id IS NULL OR s.agency_id = ?
     GROUP BY s.id
     ORDER BY s.sort_order ASC, s.id ASC`,
    agencyId,
    agencyId
  );

  res.json({ deals, stageTotals });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const b = { status_id: 1, deal_value: 0, probability: 20, ...(req.body || {}) };
  const metaErr = await validateRecordAgainstMetadata('deals', b, false, agencyId);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const client = await db.get('SELECT id FROM clients WHERE id = ? AND agency_id = ?', Number(b.client_id), agencyId);
  if (!client) {
    res.status(404).json({ error: 'Client not found in your agency' });
    return;
  }

  const customDataJson = typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {});
  const result = await db.run(
    `INSERT INTO deals (
      agency_id, client_id, title, service, status_id, deal_value, expected_close_date,
      probability, lost_reason, next_followup_date, assigned_to, notes, custom_data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    agencyId,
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

  const dealId = result.lastInsertRowid;
  const st = await db.get<any>('SELECT name FROM statuses WHERE id = ?', Number(b.status_id || 1));
  await db.run(
    'INSERT INTO activities (agency_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
    agencyId,
    Number(b.client_id),
    'Status Changed',
    `New deal "${String(b.title).trim()}" created in ${st?.name || 'New Lead'} (₹${Math.round(Number(b.deal_value || 0)).toLocaleString('en-IN')})`,
    req.user?.id || null
  );

  const created = await db.get(
    `SELECT d.*, c.name AS client_name, s.name AS status_name
     FROM deals d JOIN clients c ON c.id = d.client_id JOIN statuses s ON s.id = d.status_id
     WHERE d.id = ? AND d.agency_id = ?`,
    dealId,
    agencyId
  );
  res.status(201).json({ deal: created });
});

router.patch('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const agencyId = req.user!.agency_id;
  const existing = await db.get<any>('SELECT * FROM deals WHERE id = ? AND agency_id = ?', id, agencyId);
  if (!existing) {
    res.status(404).json({ error: 'Deal not found' });
    return;
  }

  const b = req.body || {};
  const metaErr = await validateRecordAgainstMetadata('deals', b, true, agencyId);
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

  await db.run(
    `UPDATE deals SET
      client_id = ?, title = ?, service = ?, status_id = ?, deal_value = ?,
      expected_close_date = ?, probability = ?, lost_reason = ?, next_followup_date = ?,
      assigned_to = ?, notes = ?, custom_data = ?
     WHERE id = ? AND agency_id = ?`,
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
    id,
    agencyId
  );

  if (nextStatusId !== existing.status_id) {
    const oldSt = await db.get<any>('SELECT name FROM statuses WHERE id = ?', existing.status_id);
    const newSt = await db.get<any>('SELECT name FROM statuses WHERE id = ?', nextStatusId);
    const reasonSuffix = b.lost_reason ? ` (Reason: ${b.lost_reason})` : '';
    await db.run(
      'INSERT INTO activities (agency_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
      agencyId,
      existing.client_id,
      'Status Changed',
      `Deal "${existing.title}" moved from ${oldSt?.name || existing.status_id} to ${newSt?.name || nextStatusId}${reasonSuffix}`,
      req.user?.id || null
    );
  }

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM deals WHERE id = ? AND agency_id = ?', String(req.params.id), req.user!.agency_id);
  res.json({ ok: true });
});

export default router;
