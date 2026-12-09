import { Router } from 'express';
import { db, normalizePhone } from '../db.js';
import { runWorkflowsForEvent } from '../workflows.js';

const router = Router();

const rateMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || entry.resetAt < now) {
    rateMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

async function resolveOrganization(rawOrgId?: unknown): Promise<{ id: number; name: string } | null> {
  const num = Number(rawOrgId || 0);
  if (num > 0) {
    const found = await db.get<{ id: number; name: string }>('SELECT id, name FROM organizations WHERE id = ?', num);
    return found ?? null;
  }
  const orgs = await db.all<{ id: number; name: string }>('SELECT id, name FROM organizations ORDER BY id ASC LIMIT 2');
  return orgs.length === 1 ? orgs[0] : null;
}

router.post('/lead', async (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many submissions. Please wait a few minutes and try again.' });
    return;
  }

  const b = req.body || {};
  if (b.company_website_hp && String(b.company_website_hp).trim() !== '') {
    res.status(400).json({ error: 'Spam check failed' });
    return;
  }

  const org = await resolveOrganization(b.organization_id ?? b.agency_id);
  if (!org) {
    res.status(400).json({ error: 'Organization identifier is missing or invalid for this lead form.' });
    return;
  }

  const name = String(b.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'Name is required' });
    return;
  }

  const phone = normalizePhone(b.phone);
  const whatsapp = normalizePhone(b.whatsapp) ?? phone;
  if (whatsapp) {
    const dup = await db.get<any>(
      'SELECT id FROM clients WHERE organization_id = ? AND whatsapp = ? AND archived = 0',
      org.id,
      whatsapp
    );
    if (dup) {
      await db.run(
        'INSERT INTO activities (organization_id, client_id, type, text) VALUES (?, ?, ?, ?)',
        org.id,
        dup.id,
        'Note',
        `Repeat inquiry via Public Website Form: ${b.service_required || ''} ${b.notes || ''}`.trim()
      );
      res.status(200).json({ ok: true, message: 'Thank you! We received your inquiry.' });
      return;
    }
  }

  const result = await db.run(
    `INSERT INTO clients (organization_id, name, business_name, phone, whatsapp, email, city, source, service_required, status_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Website', ?, 1, ?)`,
    org.id,
    name,
    b.business_name || null,
    phone,
    whatsapp,
    b.email || null,
    b.city || null,
    b.service_required || null,
    b.notes || null
  );

  const clientId = result.lastInsertRowid;
  await db.run(
    'INSERT INTO activities (organization_id, client_id, type, text) VALUES (?, ?, ?, ?)',
    org.id,
    clientId,
    'New Client Added',
    `Submitted via Public Website Lead Form (${b.service_required || 'General inquiry'})`
  );

  await runWorkflowsForEvent('lead_created', { organizationId: org.id, clientId, userId: null });

  res.status(201).json({ ok: true, id: clientId, message: 'Thank you! Your inquiry has been received.' });
});

export async function getStandaloneLeadFormHtml(rawOrgId?: unknown): Promise<string> {
  const org = await resolveOrganization(rawOrgId);
  const row = org
    ? await db.get<{ value?: string }>(
        "SELECT value FROM organization_settings WHERE organization_id = ? AND key = 'company_name'",
        org.id
      )
    : undefined;
  const company = (row?.value || org?.name || 'ClientKhata Organization').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Contact ${company}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; display: flex; justify-content: center; }
    .card { width: 100%; max-width: 480px; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 8px 30px rgba(15,23,42,0.06); }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p.sub { margin: 0 0 18px; color: #64748b; font-size: 13px; }
    label { display: block; font-size: 12px; font-weight: 600; margin: 12px 0 4px; color: #334155; }
    input, textarea { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 13px; }
    button { margin-top: 16px; width: 100%; padding: 11px; border: 0; border-radius: 10px; background: #4f46e5; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer; }
    .hp { position: absolute; left: -9999px; opacity: 0; height: 0; }
    .msg { margin-top: 14px; font-size: 13px; padding: 10px 12px; border-radius: 10px; display: none; }
    .ok { background: #ecfdf5; color: #047857; display: block; }
    .err { background: #fff1f2; color: #be123c; display: block; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Get in Touch with ${company}</h1>
    <p class="sub">Share your requirements and our team will reach out shortly.</p>
    <form id="leadForm">
      <input type="hidden" name="organization_id" value="${org?.id || ''}" />
      <div class="hp"><label>Website<input name="company_website_hp" tabindex="-1" autocomplete="off" /></label></div>
      <label>Full Name *</label><input name="name" required placeholder="Your full name" />
      <label>Company / Business Name</label><input name="business_name" placeholder="Optional" />
      <label>Phone / WhatsApp Number</label><input name="phone" placeholder="e.g. 919876543210" />
      <label>Email</label><input type="email" name="email" placeholder="you@company.com" />
      <label>Service Required</label><input name="service_required" placeholder="Website, SEO, App, Consulting..." />
      <label>Project Details</label><textarea name="notes" rows="3" placeholder="Tell us about your project..."></textarea>
      <button type="submit">Submit Inquiry</button>
      <div id="statusMsg" class="msg"></div>
    </form>
  </div>
  <script>
    document.getElementById('leadForm').addEventListener('submit', async function(e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const data = Object.fromEntries(fd.entries());
      const box = document.getElementById('statusMsg');
      box.className = 'msg';
      try {
        const res = await fetch('/api/public/lead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || 'Submission failed');
        box.textContent = out.message || 'Submitted!';
        box.className = 'msg ok';
        e.target.reset();
      } catch (err) {
        box.textContent = err.message;
        box.className = 'msg err';
      }
    });
  </script>
</body>
</html>`;
}

export default router;
