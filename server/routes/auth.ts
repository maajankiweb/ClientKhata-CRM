import { Router } from 'express';
import { db, hashPassword, verifyPassword } from '../db.js';
import { createSession, requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = await db.get<any>('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', String(email).trim());
  if (!user || !user.active || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = await createSession(user.id);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});

router.post('/logout', (_req, res) => {
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

router.get('/users', requireAuth, async (_req, res) => {
  const users = await db.all('SELECT id, name, email, role, active, created_at FROM users ORDER BY id ASC');
  res.json({ users });
});

router.post('/users', requireAuth, requireRole('admin'), async (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }
  const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', email);
  if (existing) {
    res.status(409).json({ error: 'A user with this email already exists' });
    return;
  }

  const result = await db.run(
    'INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)',
    name,
    email,
    hashPassword(password),
    role || 'member'
  );

  res.status(201).json({ id: result.lastInsertRowid });
});

router.patch('/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const id = String(req.params.id);
  const { name, role, active, password } = req.body || {};
  const user = await db.get<any>('SELECT * FROM users WHERE id = ?', id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  await db.run(
    'UPDATE users SET name = ?, role = ?, active = ?, password_hash = ? WHERE id = ?',
    name ?? user.name,
    role ?? user.role,
    active !== undefined ? (active ? 1 : 0) : user.active,
    password ? hashPassword(password) : user.password_hash,
    id
  );
  res.json({ ok: true });
});

export default router;
