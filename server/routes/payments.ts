import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const agencyId = req.user!.agency_id;
  const { projectId = '' } = req.query as Record<string, string>;
  const where = projectId ? 'WHERE p.agency_id = ? AND pay.project_id = ?' : 'WHERE p.agency_id = ?';
  const params = projectId ? [agencyId, Number(projectId)] : [agencyId];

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
       WHERE c.agency_id = ?
       ORDER BY pf.due DESC`,
      agencyId
    ),
  ]);

  res.json({ payments, projectBalances });
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  const agencyId = req.user!.agency_id;
  const amount = Math.round(Number(b.amount || 0));
  if (!b.project_id || amount <= 0) {
    res.status(400).json({ error: 'project_id and positive amount are required' });
    return;
  }

  const project = await db.get('SELECT id FROM projects WHERE id = ? AND agency_id = ?', Number(b.project_id), agencyId);
  if (!project) {
    res.status(404).json({ error: 'Project not found in your agency' });
    return;
  }

  const result = await db.run(
    'INSERT INTO payments (agency_id, project_id, amount, paid_on, method, kind, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
    agencyId,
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
  await db.run('DELETE FROM payments WHERE id = ? AND agency_id = ?', String(req.params.id), req.user!.agency_id);
  res.json({ ok: true });
});

export default router;
