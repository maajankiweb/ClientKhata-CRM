import { Router } from 'express';
import { db, normalizePhone } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT m.*, c.code AS client_code, c.name AS client_name
       FROM meetings m
       LEFT JOIN clients c ON c.id = m.client_id
       ORDER BY m.meeting_date DESC, m.id DESC`
    )
    .all();
  res.json({ meetings: rows });
});

router.post('/', requireAuth, requireRole('member'), (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.person_name || !b.meeting_date) {
    res.status(400).json({ error: 'person_name and meeting_date are required' });
    return;
  }

  const phone = normalizePhone(b.phone);
  const whatsapp = normalizePhone(b.whatsapp) ?? phone;
  let clientId: number | null = b.client_id ? Number(b.client_id) : null;

  if (!clientId && b.create_client !== false) {
    // Check duplicate whatsapp first
    const dup = whatsapp
      ? (db.prepare('SELECT id FROM clients WHERE whatsapp = ? AND archived = 0').get(whatsapp) as any)
      : null;
    if (dup) {
      clientId = dup.id;
    } else {
      const cRes = db
        .prepare(
          `INSERT INTO clients (name, business_name, phone, whatsapp, source, status_id, assigned_to)
           VALUES (?, ?, ?, ?, 'Personal Visit', 5, ?)`
        )
        .run(b.person_name, b.business_name || null, phone, whatsapp, req.user?.id || null);
      clientId = Number(cRes.lastInsertRowid);
    }
  }

  // Trigger trg_meeting_followup will auto-create followup + activity if client_id & next_followup_date are set
  const result = db
    .prepare(
      `INSERT INTO meetings (
        client_id, person_name, business_name, phone, whatsapp, location, meeting_date,
        purpose, discussion_summary, requirements, interest_level, potential_budget,
        next_action, next_followup_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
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

  res.status(201).json({ id: Number(result.lastInsertRowid), client_id: clientId });
});

router.delete('/:id', requireAuth, requireRole('member'), (req, res) => {
  db.prepare('DELETE FROM meetings WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

export default router;
