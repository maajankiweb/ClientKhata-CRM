import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const { projectId = '' } = req.query as Record<string, string>;
  const where = projectId ? 'WHERE pay.project_id = ?' : '';
  const params = projectId ? [Number(projectId)] : [];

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
       ORDER BY pf.due DESC`
    ),
  ]);

  res.json({ payments, projectBalances });
});

router.post('/', requireAuth, requireRole('member'), async (req, res) => {
  const b = req.body || {};
  const amount = Math.round(Number(b.amount || 0));
  if (!b.project_id || amount <= 0) {
    res.status(400).json({ error: 'project_id and positive amount are required' });
    return;
  }

  const result = await db.run(
    'INSERT INTO payments (project_id, amount, paid_on, method, kind, note) VALUES (?, ?, ?, ?, ?, ?)',
    Number(b.project_id),
    amount,
    b.paid_on || null,
    b.method || 'UPI',
    b.kind || 'payment',
    b.note || null
  );

  res.status(201).json({ id: result.lastInsertRowid });
});

router.delete('/:id', requireAuth, requireRole('manager'), async (req, res) => {
  await db.run('DELETE FROM payments WHERE id = ?', String(req.params.id));
  res.json({ ok: true });
});

export default router;
