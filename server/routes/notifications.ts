import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { evaluateTimeWorkflows } from '../workflows.js';

const router = Router();

router.get('/', requireAuth, (_req, res) => {
  try {
    evaluateTimeWorkflows();
  } catch {
    // non-fatal
  }

  const overdueFu = db
    .prepare("SELECT id, client_name, due_date, next_action, bucket FROM v_followups WHERE bucket IN ('overdue', 'today') ORDER BY due_date ASC")
    .all() as any[];

  const duePayments = db
    .prepare(
      `SELECT pf.project_id, pf.code, pf.name, pf.due, pf.payment_status, c.name AS client_name
       FROM v_project_finance pf JOIN clients c ON c.id = pf.client_id
       WHERE pf.due > 0 AND pf.status <> 'Cancelled' ORDER BY pf.due DESC`
    )
    .all() as any[];

  const wfNotifs = db
    .prepare(
      `SELECT wn.*, c.name AS client_name
       FROM workflow_notifications wn
       LEFT JOIN clients c ON c.id = wn.client_id
       WHERE wn.is_read = 0
       ORDER BY wn.id DESC LIMIT 30`
    )
    .all() as any[];

  const notifications = [
    ...wfNotifs.map((w) => ({
      id: `wf-${w.id}`,
      rawId: w.id,
      type: 'Workflow Automation',
      title: w.title,
      message: `${w.client_name ? `${w.client_name}: ` : ''}${w.message}`,
      created_at: w.created_at,
    })),
    ...overdueFu.map((f) => ({
      id: `fu-${f.id}`,
      type: f.bucket === 'overdue' ? 'Overdue Follow-up' : 'Follow-up Due Today',
      title: `${f.bucket === 'overdue' ? 'Overdue' : 'Due Today'}: ${f.client_name}`,
      message: `${f.next_action || 'Scheduled follow-up'} (${f.due_date})`,
      created_at: f.due_date,
    })),
    ...duePayments.map((p) => ({
      id: `pay-${p.project_id}`,
      type: 'Pending Payment',
      title: `Payment Due: ₹${Number(p.due).toLocaleString('en-IN')} (${p.client_name})`,
      message: `${p.name} (${p.code}) — Status: ${p.payment_status}`,
      created_at: new Date().toISOString().slice(0, 10),
    })),
  ];

  res.json({ notifications, unreadCount: notifications.length });
});

router.post('/mark-read/:id', requireAuth, (req, res) => {
  db.prepare('UPDATE workflow_notifications SET is_read = 1 WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

export default router;
