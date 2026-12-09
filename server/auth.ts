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

let cachedSecret: string | null = null;

async function getAuthSecret(): Promise<string> {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (cachedSecret) return cachedSecret;
  const row = await db.get<{ value?: string }>("SELECT value FROM settings WHERE key = '_auth_secret'");
  if (row?.value) {
    cachedSecret = row.value;
    return row.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  await db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('_auth_secret', ?)", generated);
  cachedSecret = generated;
  return generated;
}

export async function createSession(userId: number): Promise<string> {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const secret = await getAuthSecret();
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export async function verifyToken(token: string): Promise<number | null> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const secret = await getAuthSecret();
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || !data.exp || Date.now() > data.exp) return null;
    return Number(data.uid);
  } catch {
    return null;
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const token =
      (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) ||
      (typeof req.query.token === 'string' ? req.query.token : null);

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const uid = await verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    const row = await db.get<AuthUser & { active: number }>(
      'SELECT id, name, email, role, active FROM users WHERE id = ?',
      uid
    );

    if (!row || !row.active) {
      res.status(401).json({ error: 'User inactive or not found' });
      return;
    }

    req.user = { id: row.id, name: row.name, email: row.email, role: row.role };
    next();
  } catch (err) {
    next(err);
  }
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
