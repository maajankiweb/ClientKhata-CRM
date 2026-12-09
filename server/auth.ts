import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { db } from './db.js';

export type Role = 'admin' | 'manager' | 'member' | 'viewer';

export interface AuthUser {
  id: number;
  organization_id: number;
  organization_name: string;
  name: string;
  email: string;
  phone?: string | null;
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

export async function createSession(userId: number, organizationId: number): Promise<string> {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, oid: organizationId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const secret = await getAuthSecret();
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export async function verifyToken(token: string): Promise<{ uid: number; oid: number } | null> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const secret = await getAuthSecret();
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || !data.exp || Date.now() > data.exp) return null;
    return { uid: Number(data.uid), oid: Number(data.oid ?? data.aid ?? 0) };
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    const cookies = parseCookies(req.headers.cookie);
    const token =
      (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null) ||
      cookies.ck_session ||
      null;

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    const row = await db.get<any>(
      `SELECT u.id, u.organization_id, o.name AS organization_name, u.name, u.email, u.phone, u.role, u.active
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.id = ?`,
      decoded.uid
    );

    if (!row || !row.active || !row.organization_id) {
      res.status(401).json({ error: 'User inactive or organization workspace not found' });
      return;
    }

    req.user = {
      id: row.id,
      organization_id: row.organization_id,
      organization_name: row.organization_name,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: (row.role === 'super_admin' ? 'admin' : row.role) as Role,
    };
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
