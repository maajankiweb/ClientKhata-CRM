import { Router } from 'express';
import { db, normalizePhone } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db.all(
    `SELECT m.*, c.code AS client_code, c.name AS client_name
     FROM meetings m
     LEFT JOIN clients c ON c.id = m.client_id
     WHERE m.organization_id = ?
     ORDER BY m.meeting_date DESC, m.id DESC`,
    req.user!.organization_id
  );
  res.json({ meetings: rows });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  const organizationId = req.user!.organization_id;
  if (!b.person_name || !b.meeting_date) {
    res.status(400).json({ error: 'person_name and meeting_date are required' });
    return;
  }

  const phone = normalizePhone(b.phone);
  const whatsapp = normalizePhone(b.whatsapp) ?? phone;
  let clientId: number | null = b.client_id ? Number(b.client_id) : null;

  if (!clientId && b.create_client !== false) {
    const dup = whatsapp
      ? await db.get<any>('SELECT id FROM clients WHERE organization_id = ? AND whatsapp = ? AND archived = 0', organizationId, whatsapp)
      : null;
    if (dup) {
      clientId = dup.id;
    } else {
      const cRes = await db.run(
        `INSERT INTO clients (organization_id, name, business_name, phone, whatsapp, source, status_id, assigned_to)
         VALUES (?, ?, ?, ?, ?, 'Personal Visit', 5, ?)`,
        organizationId,
        b.person_name,
        b.business_name || null,
        phone,
        whatsapp,
        req.user?.id || null
      );
      clientId = cRes.lastInsertRowid;
    }
  }

  const result = await db.run(
    `INSERT INTO meetings (
      organization_id, client_id, person_name, business_name, phone, whatsapp, location, meeting_date,
      purpose, discussion_summary, requirements, interest_level, potential_budget,
      next_action, next_followup_date, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    organizationId,
    clientId,
    b.person_name,
    b.business_name || null,
    phone,
    whatsapp,
    b.location || null,
    b.meeting_date,
    b.purpose || null,
    b.discussion_summary || null,
    b.requirements || null,
    b.interest_level || 'Medium',
    b.potential_budget ? Math.round(Number(b.potential_budget)) : null,
    b.next_action || null,
    b.next_followup_date || null,
    b.notes || null
  );

  res.status(201).json({ id: result.lastInsertRowid, client_id: clientId });
});

router.delete('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM meetings WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

export default router;
