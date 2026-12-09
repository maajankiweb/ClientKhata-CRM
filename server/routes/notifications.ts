import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (_req, res) => {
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

  const notifications = [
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

export default router;
