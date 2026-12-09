import { Router } from 'express';
import { db, hashPassword, verifyPassword } from '../db.js';
import { createSession, requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(String(email).trim()) as any;
  if (!user || !user.active || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = createSession(user.id);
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

router.get('/users', requireAuth, (_req, res) => {
  const users = db
    .prepare('SELECT id, name, email, role, active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

router.post('/users', requireAuth, requireRole('admin'), (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
  if (existing) {
    res.status(409).json({ error: 'A user with this email already exists' });
    return;
  }

  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
    .run(name, email, hashPassword(password), role || 'member');

  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

router.patch('/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = String(req.params.id);
  const { name, role, active, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  db.prepare('UPDATE users SET name = ?, role = ?, active = ?, password_hash = ? WHERE id = ?').run(
    name ?? user.name,
    role ?? user.role,
    active !== undefined ? (active ? 1 : 0) : user.active,
    password ? hashPassword(password) : user.password_hash,
    id
  );
  res.json({ ok: true });
});

export default router;
