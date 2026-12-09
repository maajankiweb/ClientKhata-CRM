import { Router } from 'express';
import { db, normalizePhone } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';
import { validateRecordAgainstMetadata } from '../metadata.js';
import { runWorkflowsForEvent } from '../workflows.js';

const router = Router();

router.get('/statuses', requireAuth, async (req: AuthRequest, res) => {
  const statuses = await db.all(
    'SELECT * FROM statuses WHERE organization_id IS NULL OR organization_id = ? ORDER BY sort_order ASC, id ASC',
    req.user!.organization_id
  );
  res.json({ statuses });
});

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const { search = '', status_id = '', source = '', archived = '0' } = req.query as Record<string, string>;
  const where: string[] = ['c.organization_id = ?', 'c.archived = ?'];
  const params: any[] = [organizationId, archived === '1' ? 1 : 0];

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

  const rows = await db.all(
    `SELECT c.*, s.name AS status_name, u.name AS assigned_name,
            COALESCE((SELECT SUM(pf.budget) FROM v_project_finance pf WHERE pf.client_id = c.id), 0) AS total_budget,
            COALESCE((SELECT SUM(pf.received) FROM v_project_finance pf WHERE pf.client_id = c.id), 0) AS total_received,
            COALESCE((SELECT SUM(pf.due) FROM v_project_finance pf WHERE pf.client_id = c.id AND pf.due > 0), 0) AS total_due
     FROM clients c
     JOIN statuses s ON s.id = c.status_id
     LEFT JOIN users u ON u.id = c.assigned_to
     WHERE ${where.join(' AND ')}
     ORDER BY c.id DESC`,
    ...params
  );

  res.json({ clients: rows });
});

router.get('/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const organizationId = req.user!.organization_id;
  const client = await db.get(
    `SELECT c.*, s.name AS status_name, u.name AS assigned_name
     FROM clients c
     JOIN statuses s ON s.id = c.status_id
     LEFT JOIN users u ON u.id = c.assigned_to
     WHERE c.id = ? AND c.organization_id = ?`,
    id,
    organizationId
  );

  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const [projects, followups, meetings, payments, documents, messageLog, activities, tickets, emailLog] = await Promise.all([
    db.all(
      `SELECT p.*, pf.received, pf.due, pf.payment_status
       FROM projects p
       LEFT JOIN v_project_finance pf ON pf.project_id = p.id
       WHERE p.client_id = ? AND p.organization_id = ? ORDER BY p.id DESC`,
      id,
      organizationId
    ),
    db.all('SELECT * FROM followups WHERE client_id = ? AND organization_id = ? ORDER BY due_date ASC', id, organizationId),
    db.all('SELECT * FROM meetings WHERE client_id = ? AND organization_id = ? ORDER BY meeting_date DESC', id, organizationId),
    db.all(
      `SELECT pay.*, p.name AS project_name, p.code AS project_code
       FROM payments pay
       JOIN projects p ON p.id = pay.project_id
       WHERE p.client_id = ? AND p.organization_id = ? ORDER BY pay.id DESC`,
      id,
      organizationId
    ),
    db.all('SELECT * FROM documents WHERE client_id = ? AND organization_id = ? ORDER BY id DESC', id, organizationId),
    db.all(
      `SELECT m.*, t.name AS template_name
       FROM message_log m LEFT JOIN templates t ON t.id = m.template_id
       WHERE m.client_id = ? AND m.organization_id = ? ORDER BY m.id DESC`,
      id,
      organizationId
    ),
    db.all(
      `SELECT a.*, u.name AS actor_name
       FROM activities a LEFT JOIN users u ON u.id = a.created_by
       WHERE a.client_id = ? AND a.organization_id = ? ORDER BY a.id DESC`,
      id,
      organizationId
    ),
    db.all(
      `SELECT t.*, u.name AS assigned_name
       FROM tickets t LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.client_id = ? AND t.organization_id = ? ORDER BY t.id DESC`,
      id,
      organizationId
    ),
    db.all(
      `SELECT e.*, t.name AS template_name, u.name AS sender_name
       FROM email_log e LEFT JOIN email_templates t ON t.id = e.template_id LEFT JOIN users u ON u.id = e.sent_by
       WHERE e.client_id = ? AND e.organization_id = ? ORDER BY e.id DESC`,
      id,
      organizationId
    ),
  ]);

  res.json({ client, projects, followups, meetings, payments, documents, messageLog, activities, tickets, emailLog });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const b = { status_id: 1, source: 'Other', ...(req.body || {}) };
  const metaErr = await validateRecordAgainstMetadata('clients', b, false, organizationId);
  if (metaErr) {
    res.status(400).json({ error: metaErr });
    return;
  }

  const phone = normalizePhone(b.phone);
  const whatsapp = normalizePhone(b.whatsapp) ?? phone;

  if (whatsapp) {
    const dup = await db.get<any>(
      'SELECT id, name, code FROM clients WHERE organization_id = ? AND whatsapp = ? AND archived = 0',
      organizationId,
      whatsapp
    );
    if (dup) {
      res.status(409).json({ error: `Duplicate WhatsApp number: ${dup.name} (${dup.code})` });
      return;
    }
  }

  const statusId = Number(b.status_id || 1);
  const customDataJson =
    typeof b.custom_data === 'string' ? b.custom_data : JSON.stringify(b.custom_data || {});
  const result = await db.run(
    `INSERT INTO clients (
      organization_id, name, business_name, contact_person, phone, whatsapp, email, address, city,
      source, category, service_required, status_id, assigned_to, last_contact_date,
      next_followup_date, notes, deal_value, expected_close_date, probability, lost_reason, custom_data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    organizationId,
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

  const clientId = result.lastInsertRowid;
  await db.run(
    'INSERT INTO activities (organization_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
    organizationId,
    clientId,
    'New Client Added',
    `Added ${b.name} (${b.source || 'Other'})`,
    req.user?.id || null
  );

  if (b.next_followup_date) {
    await db.run(
      'INSERT INTO followups (organization_id, client_id, due_date, priority, next_action) VALUES (?, ?, ?, ?, ?)',
      organizationId,
      clientId,
      b.next_followup_date,
      'Medium',
      `Follow up with ${b.name}`
    );
  }

  await runWorkflowsForEvent('lead_created', { organizationId, clientId, userId: req.user?.id || null });

  const created = await db.get(
    'SELECT c.*, s.name AS status_name FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.id = ? AND c.organization_id = ?',
    clientId,
    organizationId
  );
  res.status(201).json({ client: created });
});

router.patch('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const organizationId = req.user!.organization_id;
  const existing = await db.get<any>('SELECT * FROM clients WHERE id = ? AND organization_id = ?', id, organizationId);
  if (!existing) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const b = req.body || {};
  const metaErr = await validateRecordAgainstMetadata('clients', b, true, organizationId);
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

  await db.run(
    `UPDATE clients SET
      name = ?, business_name = ?, contact_person = ?, phone = ?, whatsapp = ?,
      email = ?, address = ?, city = ?, source = ?, category = ?, service_required = ?,
      status_id = ?, assigned_to = ?, last_contact_date = ?, next_followup_date = ?,
      notes = ?, archived = ?, deal_value = ?, expected_close_date = ?, probability = ?,
      lost_reason = ?, custom_data = ?
     WHERE id = ? AND organization_id = ?`,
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
    id,
    organizationId
  );

  if (nextStatusId !== existing.status_id) {
    const oldSt = await db.get<any>('SELECT name FROM statuses WHERE id = ?', existing.status_id);
    const st = await db.get<any>('SELECT name FROM statuses WHERE id = ?', nextStatusId);
    const reasonSuffix = b.lost_reason ? ` (Reason: ${b.lost_reason})` : '';
    await db.run(
      'INSERT INTO activities (organization_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
      organizationId,
      Number(id),
      'Status Changed',
      `Status changed from ${oldSt?.name || existing.status_id} to ${st?.name || nextStatusId}${reasonSuffix}`,
      req.user?.id || null
    );
    await runWorkflowsForEvent('status_changed', {
      organizationId,
      clientId: Number(id),
      toStatusName: st?.name || '',
      userId: req.user?.id || null,
    });
  }

  res.json({ ok: true });
});

router.post('/bulk-update', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const { ids, status_id, archived } = req.body || {};
  const organizationId = req.user!.organization_id;
  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: 'ids array is required' });
    return;
  }
  for (const id of ids) {
    if (status_id !== undefined) {
      await db.run('UPDATE clients SET status_id = ? WHERE id = ? AND organization_id = ?', Number(status_id), id, organizationId);
    }
    if (archived !== undefined) {
      await db.run('UPDATE clients SET archived = ? WHERE id = ? AND organization_id = ?', archived ? 1 : 0, id, organizationId);
    }
  }
  res.json({ ok: true, updated: ids.length });
});

router.post('/:id/activities', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const organizationId = req.user!.organization_id;
  const client = await db.get('SELECT id FROM clients WHERE id = ? AND organization_id = ?', id, organizationId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }
  const { type, text } = req.body || {};
  if (!text) {
    res.status(400).json({ error: 'Activity text is required' });
    return;
  }
  await db.run(
    'INSERT INTO activities (organization_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
    organizationId,
    Number(id),
    type || 'Note',
    text,
    req.user?.id || null
  );
  await db.run("UPDATE clients SET last_contact_date = date('now') WHERE id = ? AND organization_id = ?", id, organizationId);
  res.status(201).json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  try {
    await db.run('DELETE FROM clients WHERE id = ? AND organization_id = ?', id, req.user!.organization_id);
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Cannot delete client with existing projects (archive instead).' });
  }
});

export default router;
