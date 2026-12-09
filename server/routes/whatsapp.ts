import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/templates', requireAuth, async (req: AuthRequest, res) => {
  const templates = await db.all(
    'SELECT * FROM templates WHERE is_active = 1 AND (agency_id IS NULL OR agency_id = ?) ORDER BY id ASC',
    req.user!.agency_id
  );
  res.json({ templates });
});

router.post('/templates', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const { name, category, body } = req.body || {};
  if (!name || !body) {
    res.status(400).json({ error: 'Template name and body are required' });
    return;
  }
  const result = await db.run(
    'INSERT INTO templates (agency_id, name, category, body, is_active) VALUES (?, ?, ?, ?, 1)',
    req.user!.agency_id,
    name,
    category || 'General',
    body
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

router.delete('/templates/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM templates WHERE id = ? AND agency_id = ?', String(req.params.id), req.user!.agency_id);
  res.json({ ok: true });
});

router.get('/logs', requireAuth, async (req: AuthRequest, res) => {
  const logs = await db.all(
    `SELECT m.*, c.name AS recipient_name, c.code AS client_code, c.whatsapp, t.name AS template_name
     FROM message_log m
     JOIN clients c ON c.id = m.client_id
     LEFT JOIN templates t ON t.id = m.template_id
     WHERE m.agency_id = ?
     ORDER BY m.id DESC LIMIT 200`,
    req.user!.agency_id
  );
  res.json({ logs });
});

router.post('/send', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const { client_id, template_id, whatsapp_number, body } = req.body || {};
  if (!whatsapp_number || !body) {
    res.status(400).json({ error: 'WhatsApp number and message body are required' });
    return;
  }

  const cleanNumber = String(whatsapp_number).replace(/[^\d]/g, '');

  if (client_id) {
    await db.run(
      "INSERT INTO message_log (agency_id, client_id, template_id, body, channel, status) VALUES (?, ?, ?, ?, 'whatsapp_link', 'link_opened')",
      agencyId,
      Number(client_id),
      template_id ? Number(template_id) : null,
      body
    );

    await db.run("UPDATE clients SET last_contact_date = date('now') WHERE id = ? AND agency_id = ?", Number(client_id), agencyId);

    await db.run(
      'INSERT INTO activities (agency_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
      agencyId,
      Number(client_id),
      'WhatsApp',
      String(body).slice(0, 140),
      req.user?.id || null
    );
  }

  const waUrl = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(body)}`;
  res.status(201).json({ status: 'link_opened', wa_url: waUrl });
});

export default router;
