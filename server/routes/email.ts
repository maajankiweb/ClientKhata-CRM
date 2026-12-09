import { Router } from 'express';
import nodemailer from 'nodemailer';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

async function getSmtpConfig(organizationId: number) {
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM organization_settings WHERE organization_id = ? AND (key LIKE 'smtp_%' OR key = 'company_name')",
    organizationId
  );
  const cfg: Record<string, string> = {};
  for (const r of rows) cfg[r.key] = r.value || '';
  return cfg;
}

function buildTransporter(cfg: Record<string, string>) {
  const port = Number(cfg.smtp_port || 587);
  const secure = cfg.smtp_secure === 'true' || cfg.smtp_secure === '1' || port === 465;
  return nodemailer.createTransport({
    host: cfg.smtp_host,
    port,
    secure,
    auth:
      cfg.smtp_user && cfg.smtp_pass
        ? { user: cfg.smtp_user, pass: cfg.smtp_pass }
        : undefined,
  });
}

router.get('/templates', requireAuth, async (req: AuthRequest, res) => {
  const templates = await db.all(
    'SELECT * FROM email_templates WHERE organization_id IS NULL OR organization_id = ? ORDER BY id ASC',
    req.user!.organization_id
  );
  res.json({ templates });
});

router.post('/templates', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.name || !b.subject || !b.body) {
    res.status(400).json({ error: 'Name, subject, and body are required' });
    return;
  }
  try {
    const result = await db.run(
      'INSERT INTO email_templates (organization_id, name, category, subject, body, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      req.user!.organization_id,
      String(b.name).trim(),
      b.category || 'General',
      String(b.subject).trim(),
      String(b.body)
    );
    const template = await db.get('SELECT * FROM email_templates WHERE id = ?', result.lastInsertRowid);
    res.status(201).json({ template });
  } catch {
    res.status(409).json({ error: 'An email template with this name already exists' });
  }
});

router.delete('/templates/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM email_templates WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

router.get('/logs', requireAuth, async (req: AuthRequest, res) => {
  const { client_id = '' } = req.query as Record<string, string>;
  const whereParts = ['e.organization_id = ?'];
  const params: any[] = [req.user!.organization_id];
  if (client_id) {
    whereParts.push('e.client_id = ?');
    params.push(Number(client_id));
  }
  const where = `WHERE ${whereParts.join(' AND ')}`;
  const logs = await db.all(
    `SELECT e.*, c.name AS client_name, c.code AS client_code, t.name AS template_name, u.name AS sender_name
     FROM email_log e
     JOIN clients c ON c.id = e.client_id
     LEFT JOIN email_templates t ON t.id = e.template_id
     LEFT JOIN users u ON u.id = e.sent_by
     ${where}
     ORDER BY e.id DESC LIMIT 100`,
    ...params
  );
  res.json({ logs });
});

router.get('/smtp-status', requireAuth, async (req: AuthRequest, res) => {
  const cfg = await getSmtpConfig(req.user!.organization_id);
  res.json({
    configured: Boolean(cfg.smtp_host && (cfg.smtp_from_email || cfg.smtp_user)),
    host: cfg.smtp_host || '',
    port: cfg.smtp_port || '587',
    fromEmail: cfg.smtp_from_email || cfg.smtp_user || '',
    fromName: cfg.smtp_from_name || cfg.company_name || req.user!.organization_name || 'ClientKhata',
  });
});

router.post('/test-smtp', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const cfg = await getSmtpConfig(req.user!.organization_id);
  if (!cfg.smtp_host) {
    res.status(400).json({ error: 'SMTP host is not configured in Settings.' });
    return;
  }
  try {
    const transporter = buildTransporter(cfg);
    await transporter.verify();
    res.json({ ok: true, message: 'SMTP connection verified successfully.' });
  } catch (err: any) {
    res.status(400).json({ error: `SMTP connection failed: ${err.message}` });
  }
});

router.post('/send', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const b = req.body || {};
  const clientId = Number(b.client_id || 0);
  const toEmail = String(b.to_email || '').trim();
  const subject = String(b.subject || '').trim();
  const body = String(b.body || '').trim();

  if (!clientId || !toEmail || !subject || !body) {
    res.status(400).json({ error: 'Client, recipient email, subject, and message body are required' });
    return;
  }
  if (toEmail.includes(',') || toEmail.includes(';') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    res.status(400).json({ error: 'Provide exactly one valid recipient email address (mass email is disabled).' });
    return;
  }

  const client = await db.get('SELECT id FROM clients WHERE id = ? AND organization_id = ?', clientId, organizationId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const cfg = await getSmtpConfig(organizationId);
  if (!cfg.smtp_host) {
    res.status(400).json({ error: 'SMTP is not configured yet. Add your SMTP host, port, and credentials in Settings.' });
    return;
  }

  const fromEmail = cfg.smtp_from_email || cfg.smtp_user;
  const fromName = cfg.smtp_from_name || cfg.company_name || req.user!.organization_name || 'ClientKhata';

  try {
    const transporter = buildTransporter(cfg);
    await transporter.sendMail({
      from: fromName ? `"${fromName}" <${fromEmail}>` : fromEmail,
      to: toEmail,
      subject,
      text: body,
    });

    await db.run(
      'INSERT INTO email_log (organization_id, client_id, template_id, to_email, subject, body, status, sent_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      organizationId,
      clientId,
      b.template_id ? Number(b.template_id) : null,
      toEmail,
      subject,
      body,
      'sent',
      req.user?.id || null
    );

    await db.run(
      'INSERT INTO activities (organization_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
      organizationId,
      clientId,
      'Email',
      `Sent email to ${toEmail}: "${subject}"`,
      req.user?.id || null
    );
    await db.run("UPDATE clients SET last_contact_date = date('now') WHERE id = ? AND organization_id = ?", clientId, organizationId);

    res.json({ ok: true, message: `Email sent to ${toEmail} and logged to activity timeline.` });
  } catch (err: any) {
    await db.run(
      'INSERT INTO email_log (organization_id, client_id, template_id, to_email, subject, body, status, error_message, sent_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      organizationId,
      clientId,
      b.template_id ? Number(b.template_id) : null,
      toEmail,
      subject,
      body,
      'failed',
      err.message || 'SMTP error',
      req.user?.id || null
    );
    res.status(502).json({ error: `Failed to send email: ${err.message}` });
  }
});

export default router;
