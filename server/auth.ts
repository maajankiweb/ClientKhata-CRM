import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { db } from './db.js';

export type Role = 'super_admin' | 'admin' | 'manager' | 'member' | 'viewer';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

const ROLE_RANK: Record<Role, number> = {
  viewer: 1,
  member: 2,
  manager: 3,
  admin: 4,
  super_admin: 5,
};

function getAuthSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const row = db.prepare("SELECT value FROM settings WHERE key = '_auth_secret'").get() as { value?: string } | undefined;
  if (row?.value) return row.value;
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('_auth_secret', ?)").run(generated);
  return generated;
}

export function createSession(userId: number): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token: string): number | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', getAuthSecret()).update(payload).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || !data.exp || Date.now() > data.exp) return null;
    return Number(data.uid);
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token =
    (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) ||
    (typeof req.query.token === 'string' ? req.query.token : null);

  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const uid = verifyToken(token);
  if (!uid) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  const row = db
    .prepare('SELECT id, name, email, role, active FROM users WHERE id = ?')
    .get(uid) as (AuthUser & { active: number }) | undefined;

  if (!row || !row.active) {
    res.status(401).json({ error: 'User inactive or not found' });
    return;
  }

  req.user = { id: row.id, name: row.name, email: row.email, role: row.role };
  next();
}

export function requireRole(minRole: Role) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if ((ROLE_RANK[req.user.role] || 0) < ROLE_RANK[minRole]) {
      res.status(403).json({ error: `Requires ${minRole} role or higher` });
      return;
    }
    next();
  };
}
