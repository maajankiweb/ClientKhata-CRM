import { Router } from 'express';
import { db, normalizePhone } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { validateRecordAgainstMetadata } from '../metadata.js';
import { runWorkflowsForEvent } from '../workflows.js';

const router = Router();

router.get('/statuses', requireAuth, (_req, res) => {
  const statuses = db.prepare('SELECT * FROM statuses ORDER BY sort_order ASC, id ASC').all();
  res.json({ statuses });
});

router.get('/', requireAuth, (req, res) => {
  const { search = '', status_id = '', source = '', archived = '0' } = req.query as Record<string, string>;
  const where: string[] = ['c.archived = ?'];
  const params: any[] = [archived === '1' ? 1 : 0];

  if (search) {
    const q = `%${search}%`;
    where.push('(c.name LIKE ? OR c.business_name LIKE ? OR c.code LIKE ? OR c.phone LIKE ? OR c.whatsapp LIKE ? OR c.city LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  if (status_id) {
    where.push('c.status_id = ?');
    params.push(Number(status_id));
  }
  if (source) {
    where.push('c.source = ?');
    params.push(source);
  }

  const rows = db
    .prepare(
      `SELECT c.*, s.name AS status_name, u.name AS assigned_name,
              COALESCE((SELECT SUM(pf.budget) FROM v_project_finance pf WHERE pf.client_id = c.id), 0) AS total_budget,
              COALESCE((SELECT SUM(pf.received) FROM v_project_finance pf WHERE pf.client_id = c.id), 0) AS total_received,
              COALESCE((SELECT SUM(pf.due) FROM v_project_finance pf WHERE pf.client_id = c.id AND pf.due > 0), 0) AS total_due
       FROM clients c
       JOIN statuses s ON s.id = c.status_id
       LEFT JOIN users u ON u.id = c.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY c.id DESC`
    )
    .all(...params);

  res.json({ clients: rows });
});

router.get('/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const client = db
    .prepare(
      `SELECT c.*, s.name AS status_name, u.name AS assigned_name
       FROM clients c
       JOIN statuses s ON s.id = c.status_id
       LEFT JOIN users u ON u.id = c.assigned_to
       WHERE c.id = ?`
    )
    .get(id);

  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const projects = db
    .prepare(
      `SELECT p.*, pf.received, pf.due, pf.payment_status
       FROM projects p
       LEFT JOIN v_project_finance pf ON pf.project_id = p.id
       WHERE p.client_id = ? ORDER BY p.id DESC`
    )
    .all(id);
  const followups = db.prepare('SELECT * FROM followups WHERE client_id = ? ORDER BY due_date ASC').all(id);
  const meetings = db.prepare('SELECT * FROM meetings WHERE client_id = ? ORDER BY meeting_date DESC').all(id);
  const payments = db
    .prepare(
      `SELECT pay.*, p.name AS project_name, p.code AS project_code
       FROM payments pay
       JOIN projects p ON p.id = pay.project_id
       WHERE p.client_id = ? ORDER BY pay.id DESC`
    )
    .all(id);
  const documents = db.prepare('SELECT * FROM documents WHERE client_id = ? ORDER BY id DESC').all(id);
  const messageLog = db
    .prepare(
      `SELECT m.*, t.name AS template_name
       FROM message_log m LEFT JOIN templates t ON t.id = m.template_id
       WHERE m.client_id = ? ORDER BY m.id DESC`
    )
    .all(id);
  const activities = db
    .prepare(
      `SELECT a.*, u.name AS actor_name
       FROM activities a LEFT JOIN users u ON u.id = a.created_by
       WHERE a.client_id = ? ORDER BY a.id DESC`
    )
    .all(id);
  const tickets = db
    .prepare(
      `SELECT t.*, u.name AS assigned_name
       FROM tickets t LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.client_id = ? ORDER BY t.id DESC`
    )
    .all(id);
  const emailLog = db
    .prepare(
      `SELECT e.*, t.name AS template_name, u.name AS sender_name
       FROM email_log e LEFT JOIN email_templates t ON t.id = e.template_id LEFT JOIN users u ON u.id = e.sent_by
       WHERE e.client_id = ? ORDER BY e.id DESC`
    )
    .all(id);

  res.json({ client, projects, followups, meetings, payments, documents, messageLog, activities, tickets, emailLog });
});

router.post('/', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const b = { status_id: 1, source: 'Other', ...(req.body || {}) };
  const metaErr = validateRecordAgainstMetadata('clients', b, false);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const phone = normalizePhone(b.phone);
  const whatsapp = normalizePhone(b.whatsapp) ?? phone;

  if (whatsapp) {
    const dup = db
      .prepare('SELECT id, name, code FROM clients WHERE whatsapp = ? AND archived = 0')
      .get(whatsapp) as any;
    if (dup) {
      res.status(409).json({ error: `Duplicate WhatsApp number: ${dup.name} (${dup.code})` });
      return;
    }
  }

  const statusId = Number(b.status_id || 1);
  const customDataJson =
    typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {});
  const result = db
    .prepare(
      `INSERT INTO clients (
        name, business_name, contact_person, phone, whatsapp, email, address, city,
        source, category, service_required, status_id, assigned_to, last_contact_date,
        next_followup_date, notes, deal_value, expected_close_date, probability, lost_reason, custom_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(b.name).trim(),
      b.business_name || null,
      b.contact_person || null,
      phone,
      whatsapp,
      b.email || null,
      b.address || null,
      b.city || null,
      b.source || 'Other',
      b.category || null,
      b.service_required || null,
      statusId,
      b.assigned_to ? Number(b.assigned_to) : req.user?.id || null,
      b.last_contact_date || null,
      b.next_followup_date || null,
      b.notes || null,
      Math.max(0, Math.round(Number(b.deal_value || 0))),
      b.expected_close_date || null,
      b.probability !== undefined && b.probability !== '' ? Math.min(100, Math.max(0, Number(b.probability))) : 20,
      b.lost_reason || null,
      customDataJson
    );

  const clientId = Number(result.lastInsertRowid);
  db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
    clientId,
    'New Client Added',
    `Added ${b.name} (${b.source || 'Other'})`,
    req.user?.id || null
  );

  if (b.next_followup_date) {
    db.prepare('INSERT INTO followups (client_id, due_date, priority, next_action) VALUES (?, ?, ?, ?)').run(
      clientId,
      b.next_followup_date,
      'Medium',
      `Follow up with ${b.name}`
    );
  }

  runWorkflowsForEvent('lead_created', { clientId, userId: req.user?.id || null });

  const created = db
    .prepare('SELECT c.*, s.name AS status_name FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.id = ?')
    .get(clientId);
  res.status(201).json({ client: created });
});

router.patch('/:id', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const b = req.body || {};
  const metaErr = validateRecordAgainstMetadata('clients', b, true);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }
  const phone = b.phone !== undefined ? normalizePhone(b.phone) : existing.phone;
  const whatsapp = b.whatsapp !== undefined ? normalizePhone(b.whatsapp) : existing.whatsapp;
  const nextStatusId = b.status_id !== undefined ? Number(b.status_id) : existing.status_id;
  const customDataJson =
    b.custom_data !== undefined
      ? typeof b.custom_data === 'string'
        ? b.custom_data
        : JSON.stringify(b.custom_data || {})
      : existing.custom_data || '{}';

  db.prepare(
    `UPDATE clients SET
      name = ?, business_name = ?, contact_person = ?, phone = ?, whatsapp = ?,
      email = ?, address = ?, city = ?, source = ?, category = ?, service_required = ?,
      status_id = ?, assigned_to = ?, last_contact_date = ?, next_followup_date = ?,
      notes = ?, archived = ?, deal_value = ?, expected_close_date = ?, probability = ?,
      lost_reason = ?, custom_data = ?
     WHERE id = ?`
  ).run(
    b.name ?? existing.name,
    b.business_name !== undefined ? b.business_name || null : existing.business_name,
    b.contact_person !== undefined ? b.contact_person || null : existing.contact_person,
    phone,
    whatsapp,
    b.email !== undefined ? b.email || null : existing.email,
    b.address !== undefined ? b.address || null : existing.address,
    b.city !== undefined ? b.city || null : existing.city,
    b.source ?? existing.source,
    b.category !== undefined ? b.category || null : existing.category,
    b.service_required !== undefined ? b.service_required || null : existing.service_required,
    nextStatusId,
    b.assigned_to !== undefined ? (b.assigned_to ? Number(b.assigned_to) : null) : existing.assigned_to,
    b.last_contact_date !== undefined ? b.last_contact_date || null : existing.last_contact_date,
    b.next_followup_date !== undefined ? b.next_followup_date || null : existing.next_followup_date,
    b.notes !== undefined ? b.notes || null : existing.notes,
    b.archived !== undefined ? (b.archived ? 1 : 0) : existing.archived,
    b.deal_value !== undefined ? Math.max(0, Math.round(Number(b.deal_value || 0))) : existing.deal_value ?? 0,
    b.expected_close_date !== undefined ? b.expected_close_date || null : existing.expected_close_date,
    b.probability !== undefined ? Math.min(100, Math.max(0, Number(b.probability ?? 20))) : existing.probability ?? 20,
    b.lost_reason !== undefined ? b.lost_reason || null : existing.lost_reason,
    customDataJson,
    id
  );

  if (nextStatusId !== existing.status_id) {
    const oldSt = db.prepare('SELECT name FROM statuses WHERE id = ?').get(existing.status_id) as any;
    const st = db.prepare('SELECT name FROM statuses WHERE id = ?').get(nextStatusId) as any;
    const reasonSuffix = b.lost_reason ? ` (Reason: ${b.lost_reason})` : '';
    db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
      Number(id),
      'Status Changed',
      `Status changed from ${oldSt?.name || existing.status_id} to ${st?.name || nextStatusId}${reasonSuffix}`,
      req.user?.id || null
    );
    runWorkflowsForEvent('status_changed', {
      clientId: Number(id),
      toStatusName: st?.name || '',
      userId: req.user?.id || null,
    });
  }

  res.json({ ok: true });
});

router.post('/bulk-update', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const { ids, status_id, archived } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: 'ids array is required' });
    return;
  }
  for (const id of ids) {
    if (status_id !== undefined) {
      db.prepare('UPDATE clients SET status_id = ? WHERE id = ?').run(Number(status_id), id);
    }
    if (archived !== undefined) {
      db.prepare('UPDATE clients SET archived = ? WHERE id = ?').run(archived ? 1 : 0, id);
    }
  }
  res.json({ ok: true, updated: ids.length });
});

router.post('/:id/activities', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { type, text } = req.body || {};
  if (!text) {
    res.status(400).json({ error: 'Activity text is required' });
    return;
  }
  db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
    Number(id),
    type || 'Note',
    text,
    req.user?.id || null
  );
  db.prepare("UPDATE clients SET last_contact_date = date('now') WHERE id = ?").run(id);
  res.status(201).json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('manager'), (req, res) => {
  const id = String(req.params.id);
  try {
    db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(409).json({ error: 'Cannot delete client with existing projects (archive instead).' });
  }
});

export default router;
