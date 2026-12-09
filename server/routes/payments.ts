import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const { projectId = '' } = req.query as Record<string, string>;
  const where = projectId ? 'WHERE p.organization_id = ? AND pay.project_id = ?' : 'WHERE p.organization_id = ?';
  const params = projectId ? [organizationId, Number(projectId)] : [organizationId];

  const [payments, projectBalances] = await Promise.all([
    db.all(
      `SELECT pay.*, p.name AS project_name, p.code AS project_code,
              c.id AS client_id, c.name AS client_name, c.code AS client_code
       FROM payments pay
       JOIN projects p ON p.id = pay.project_id
       JOIN clients c ON c.id = p.client_id
       ${where}
       ORDER BY pay.id DESC`,
      ...params
    ),
    db.all(
      `SELECT pf.*, c.name AS client_name, c.business_name, c.whatsapp, c.phone
       FROM v_project_finance pf
       JOIN clients c ON c.id = pf.client_id
       WHERE c.organization_id = ?
       ORDER BY pf.due DESC`,
      organizationId
    ),
  ]);

  res.json({ payments, projectBalances });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  const organizationId = req.user!.organization_id;
  const amount = Math.round(Number(b.amount || 0));
  if (!b.project_id || amount <= 0) {
    res.status(400).json({ error: 'project_id and positive amount are required' });
    return;
  }

  const project = await db.get('SELECT id FROM projects WHERE id = ? AND organization_id = ?', Number(b.project_id), organizationId);
  if (!project) {
    res.status(404).json({ error: 'Project not found in your organization' });
    return;
  }

  const result = await db.run(
    'INSERT INTO payments (organization_id, project_id, amount, paid_on, method, kind, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
    organizationId,
    Number(b.project_id),
    amount,
    b.paid_on || null,
    b.method || 'UPI',
    b.kind || 'payment',
    b.note || null
  );

  res.status(201).json({ id: result.lastInsertRowid });
});

router.delete('/:id', requireAuth, requireRole('manager'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM payments WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

export default router;
