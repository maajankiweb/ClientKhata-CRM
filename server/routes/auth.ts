import { Router, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { db, hashPassword, isServerless, normalizePhone, verifyPassword } from '../db.js';
import { createSession, requireAuth, requireRole, type AuthRequest, type Role } from '../auth.js';

const router = Router();
const ALLOWED_ROLES: Role[] = ['admin', 'manager', 'member', 'viewer'];
const SESSION_COOKIE = 'ck_session';

// Sliding-window rate limit for auth attempts (10 attempts / 15 min per IP+bucket)
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
    .split(',')[0]
    .trim();
}

function checkAuthRateLimit(req: Request, bucket: string, maxAttempts = 10): { ok: boolean; retryMinutes: number } {
  const key = `${bucket}:${getClientIp(req)}`;
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return { ok: true, retryMinutes: 0 };
  }
  if (entry.count >= maxAttempts) {
    const retryMinutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    return { ok: false, retryMinutes };
  }
  entry.count += 1;
  return { ok: true, retryMinutes: 0 };
}

function resetAuthRateLimit(req: Request, bucket: string) {
  authAttempts.delete(`${bucket}:${getClientIp(req)}`);
}

function isSecureRequest(req: Request): boolean {
  return Boolean(
    req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      process.env.HTTPS === 'true' ||
      process.env.VERCEL === '1'
  );
}

function setSessionCookie(req: Request, res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/',
  });
}

async function seedOrganizationDefaults(organizationId: number, organizationName: string) {
  await db.run(
    'INSERT OR IGNORE INTO organization_settings (organization_id, key, value) VALUES (?, ?, ?)',
    organizationId,
    'company_name',
    organizationName
  );
  await db.run(
    'INSERT OR IGNORE INTO organization_settings (organization_id, key, value) VALUES (?, ?, ?)',
    organizationId,
    'currency',
    'INR'
  );
  await db.run(
    'INSERT OR IGNORE INTO organization_settings (organization_id, key, value) VALUES (?, ?, ?)',
    organizationId,
    'country_code',
    '91'
  );

  const defaultRules = [
    ['Welcome Follow-up on New Lead', 'lead_created', '{}', 'create_followup', '{"days_offset":1,"priority":"High","next_action":"Initial discovery call"}'],
    ['Kickoff Task for Active Client', 'status_changed', '{"to_status":"Active Client"}', 'create_task', '{"title":"Client kickoff & onboarding checklist","priority":"High","days_offset":2}'],
    ['Notify on Overdue Follow-up', 'followup_overdue', '{}', 'show_notification', '{"title":"Overdue Follow-up Alert","message":"Client has an overdue follow-up scheduled."}'],
    ['Note on Inactive Lead (30 Days)', 'inactive_days', '{"days":30}', 'add_activity', '{"text":"Lead inactive for 30+ days — consider sending re-engagement WhatsApp."}'],
  ];
  for (const [name, trig, tCfg, act, aCfg] of defaultRules) {
    await db.run(
      'INSERT OR IGNORE INTO workflow_rules (organization_id, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default) VALUES (?, ?, ?, ?, ?, ?, 1, 1)',
      organizationId,
      name,
      trig,
      tCfg,
      act,
      aCfg
    );
  }
}

router.post('/register', async (req, res) => {
  const rl = checkAuthRateLimit(req, 'register', 8);
  if (!rl.ok) {
    res.status(429).json({ error: `Too many signup attempts. Please wait ${rl.retryMinutes} minute(s) and try again.` });
    return;
  }
  const b = req.body || {};
  const organizationName = String(b.organization_name ?? b.agency_name ?? '').trim();
  const ownerName = String(b.owner_name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const phoneRaw = String(b.phone || '').trim();
  const password = String(b.password || '');
  const confirmPassword = String(b.confirm_password ?? password);

  if (!organizationName) {
    res.status(400).json({ error: 'Organization Name is required' });
    return;
  }
  if (!ownerName) {
    res.status(400).json({ error: 'Owner Name is required' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'A valid Email Address is required' });
    return;
  }
  if (!phoneRaw) {
    res.status(400).json({ error: 'Phone Number is required' });
    return;
  }
  const normalizedPhone = normalizePhone(phoneRaw);
  if (!normalizedPhone) {
    res.status(400).json({ error: 'Phone Number must be 10–15 digits (include country code)' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password and Confirm Password do not match' });
    return;
  }

  const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email address already exists' });
    return;
  }

  const countBefore = await db.get<{ c: number }>('SELECT COUNT(*) as c FROM organizations');
  const isFirstOrganization = (countBefore?.c || 0) === 0;

  const created = await db.transaction(async (tx) => {
    const orgRes = await tx.run(
      'INSERT INTO organizations (name, owner_name, email, phone) VALUES (?, ?, ?, ?)',
      organizationName,
      ownerName,
      email,
      normalizedPhone
    );
    const organizationId = orgRes.lastInsertRowid;

    const uRes = await tx.run(
      'INSERT INTO users (organization_id, name, email, phone, password_hash, role, active) VALUES (?, ?, ?, ?, ?, ?, 1)',
      organizationId,
      ownerName,
      email,
      normalizedPhone,
      hashPassword(password),
      'admin'
    );
    const userId = uRes.lastInsertRowid;

    // Preserve any legacy Excel-imported records (organization_id IS NULL) into the first registered local organization only
    if (isFirstOrganization) {
      const legacyTables = [
        'clients',
        'projects',
        'payments',
        'followups',
        'meetings',
        'activities',
        'documents',
        'message_log',
        'deals',
        'tasks',
        'services',
        'invoices',
        'saved_reports',
        'workflow_notifications',
        'notifications',
        'tickets',
        'email_log',
      ];
      for (const tbl of legacyTables) {
        await tx.run(`UPDATE ${tbl} SET organization_id = ? WHERE organization_id IS NULL`, organizationId);
      }
      await tx.run("UPDATE clients SET assigned_to = ? WHERE organization_id = ? AND assigned_to IS NULL", userId, organizationId);
    }

    return { organizationId, userId };
  });

  await seedOrganizationDefaults(created.organizationId, organizationName);

  const token = await createSession(created.userId, created.organizationId);
  setSessionCookie(req, res, token);
  res.status(201).json({
    token,
    user: {
      id: created.userId,
      organization_id: created.organizationId,
      organization_name: organizationName,
      name: ownerName,
      email,
      phone: normalizedPhone,
      role: 'admin' as Role,
    },
  });
});

router.post('/login', async (req, res) => {
  const rl = checkAuthRateLimit(req, 'login', 10);
  if (!rl.ok) {
    res.status(429).json({ error: `Too many login attempts. Please try again in ${rl.retryMinutes} minute(s).` });
    return;
  }

  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = await db.get<any>(
    `SELECT u.*, o.name AS organization_name
     FROM users u
     LEFT JOIN organizations o ON o.id = u.organization_id
     WHERE LOWER(u.email) = LOWER(?)`,
    String(email).trim()
  );
  if (!user || !user.active || !user.organization_id || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  resetAuthRateLimit(req, 'login');
  const token = await createSession(user.id, user.organization_id);
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: {
      id: user.id,
      organization_id: user.organization_id,
      organization_name: user.organization_name,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    },
  });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

router.post('/forgot-password', async (req, res) => {
  const rl = checkAuthRateLimit(req, 'forgot', 6);
  if (!rl.ok) {
    res.status(429).json({ error: `Too many reset requests. Please try again in ${rl.retryMinutes} minute(s).` });
    return;
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Email address is required' });
    return;
  }

  const user = await db.get<any>(
    `SELECT u.id, u.organization_id, u.name, u.email, o.name AS organization_name
     FROM users u JOIN organizations o ON o.id = u.organization_id
     WHERE LOWER(u.email) = LOWER(?) AND u.active = 1`,
    email
  );

  if (!user) {
    res.json({
      ok: true,
      message: 'If an account exists for that email, password reset instructions have been prepared.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  await db.run(
    'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    user.id,
    tokenHash,
    expiresAt
  );

  // Check organization SMTP first, then global env SMTP
  const smtpRows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM organization_settings WHERE organization_id = ? AND key LIKE 'smtp_%'",
    user.organization_id
  );
  const smtp: Record<string, string> = {};
  for (const r of smtpRows) smtp[r.key] = r.value || '';

  const smtpHost = smtp.smtp_host || process.env.SMTP_HOST || '';
  const smtpPort = Number(smtp.smtp_port || process.env.SMTP_PORT || 587);
  const smtpUser = smtp.smtp_user || process.env.SMTP_USER || '';
  const smtpPass = smtp.smtp_pass || process.env.SMTP_PASS || '';
  const fromEmail = smtp.smtp_from_email || process.env.SMTP_FROM_EMAIL || smtpUser;
  const origin = req.headers.origin || `http://${req.headers.host || 'localhost:5173'}`;
  const resetUrl = `${origin}/reset-password?token=${rawToken}`;

  if (smtpHost && fromEmail) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtp.smtp_secure === 'true' || smtpPort === 465,
        auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
      });
      await transporter.sendMail({
        from: `"${user.organization_name || 'ClientKhata'}" <${fromEmail}>`,
        to: user.email,
        subject: 'Reset your ClientKhata password',
        text: `Hello ${user.name},\n\nUse the link below to reset your ClientKhata password (valid for 30 minutes):\n${resetUrl}\n\nReset Token: ${rawToken}\n`,
      });
      res.json({ ok: true, sentViaEmail: true, message: 'Password reset link sent to your email address.' });
      return;
    } catch {
      // fall through
    }
  }

  if (!isServerless) {
    res.json({
      ok: true,
      sentViaEmail: false,
      localResetToken: rawToken,
      resetPath: `/reset-password?token=${rawToken}`,
      message: 'SMTP is not configured locally. Use the reset token below to set a new password.',
    });
    return;
  }

  res.json({
    ok: true,
    sentViaEmail: false,
    message: 'SMTP is not configured for this workspace. Please ask your organization admin to update your password in Team Management or configure SMTP in Settings.',
  });
});

router.post('/reset-password', async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const password = String(req.body?.password || '');
  const confirmPassword = String(req.body?.confirm_password ?? password);

  if (!token) {
    res.status(400).json({ error: 'Reset token is required' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = await db.get<any>(
    'SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL',
    tokenHash
  );

  if (!row || new Date(row.expires_at) < new Date()) {
    res.status(400).json({ error: 'Reset token is invalid or expired' });
    return;
  }

  await db.transaction(async (tx) => {
    await tx.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), row.user_id);
    await tx.run("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?", row.id);
  });

  res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
});

router.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');
  const confirmPassword = String(req.body?.confirm_password ?? newPassword);

  if (!currentPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'Current password and new password (min 6 chars) are required' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match' });
    return;
  }

  const user = await db.get<any>('SELECT * FROM users WHERE id = ?', req.user!.id);
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(newPassword), user.id);
  res.json({ ok: true, message: 'Password updated successfully.' });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

router.get('/users', requireAuth, async (req: AuthRequest, res) => {
  const users = await db.all(
    'SELECT id, organization_id, name, email, phone, role, active, created_at FROM users WHERE organization_id = ? ORDER BY id ASC',
    req.user!.organization_id
  );
  res.json({ users });
});

router.post('/users', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const { name, email, phone, password, role } = req.body || {};
  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }
  const safeRole: Role = ALLOWED_ROLES.includes(role) ? role : 'member';
  const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', String(email).trim());
  if (existing) {
    res.status(409).json({ error: 'A user with this email already exists' });
    return;
  }

  const result = await db.run(
    'INSERT INTO users (organization_id, name, email, phone, password_hash, role, active) VALUES (?, ?, ?, ?, ?, ?, 1)',
    req.user!.organization_id,
    String(name).trim(),
    String(email).trim().toLowerCase(),
    normalizePhone(phone),
    hashPassword(String(password)),
    safeRole
  );

  res.status(201).json({ id: result.lastInsertRowid });
});

router.patch('/users/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const { name, role, active, password, phone } = req.body || {};
  const user = await db.get<any>('SELECT * FROM users WHERE id = ? AND organization_id = ?', id, req.user!.organization_id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const safeRole: Role = role && ALLOWED_ROLES.includes(role) ? role : user.role;
  await db.run(
    'UPDATE users SET name = ?, phone = ?, role = ?, active = ?, password_hash = ? WHERE id = ? AND organization_id = ?',
    name ?? user.name,
    phone !== undefined ? normalizePhone(phone) : user.phone,
    safeRole,
    active !== undefined ? (active ? 1 : 0) : user.active,
    password ? hashPassword(String(password)) : user.password_hash,
    id,
    req.user!.organization_id
  );
  res.json({ ok: true });
});

export default router;
