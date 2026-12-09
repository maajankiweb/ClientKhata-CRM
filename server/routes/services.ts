import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const { activeOnly = '', category = '', search = '' } = req.query as Record<string, string>;
  const where: string[] = ['organization_id = ?'];
  const params: any[] = [organizationId];

  if (activeOnly === '1') where.push('is_active = 1');
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(name LIKE ? OR description LIKE ? OR code LIKE ? OR category LIKE ?)');
    params.push(q, q, q, q);
  }

  const services = await db.all(`SELECT * FROM services WHERE ${where.join(' AND ')} ORDER BY id DESC`, ...params);
  res.json({ services });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.name || !String(b.name).trim()) {
    res.status(400).json({ error: 'Service name is required' });
    return;
  }

  const result = await db.run(
    'INSERT INTO services (organization_id, name, description, default_price, tax_pct, category, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
    req.user!.organization_id,
    String(b.name).trim(),
    b.description || null,
    Math.max(0, Math.round(Number(b.default_price || 0))),
    Math.min(100, Math.max(0, Number(b.tax_pct ?? 18))),
    String(b.category || 'General').trim(),
    b.is_active === 0 || b.is_active === false ? 0 : 1
  );

  const service = await db.get('SELECT * FROM services WHERE id = ?', result.lastInsertRowid);
  res.status(201).json({ service });
});

router.patch('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const organizationId = req.user!.organization_id;
  const existing = await db.get<any>('SELECT * FROM services WHERE id = ? AND organization_id = ?', id, organizationId);
  if (!existing) {
    res.status(404).json({ error: 'Service not found' });
    return;
  }

  const b = req.body || {};
  await db.run(
    'UPDATE services SET name = ?, description = ?, default_price = ?, tax_pct = ?, category = ?, is_active = ? WHERE id = ? AND organization_id = ?',
    b.name !== undefined ? String(b.name).trim() : existing.name,
    b.description !== undefined ? b.description || null : existing.description,
    b.default_price !== undefined ? Math.max(0, Math.round(Number(b.default_price || 0))) : existing.default_price,
    b.tax_pct !== undefined ? Math.min(100, Math.max(0, Number(b.tax_pct))) : existing.tax_pct,
    b.category !== undefined ? String(b.category).trim() || 'General' : existing.category,
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    id,
    organizationId
  );

  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM services WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

export default router;
