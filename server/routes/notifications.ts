import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, type AuthRequest } from '../auth.js';
import { evaluateTimeWorkflows } from '../workflows.js';

const router = Router();

async function syncOrganizationNotifications(organizationId: number) {
  try {
    await evaluateTimeWorkflows(organizationId);
  } catch {
    // non-fatal
  }

  const [overdueFu, duePayments, overdueTasks] = await Promise.all([
    db.all<any>(
      `SELECT vf.id, vf.client_id, vf.client_name, vf.due_date, vf.next_action, vf.bucket
       FROM v_followups vf
       JOIN clients c ON c.id = vf.client_id
       WHERE c.organization_id = ? AND vf.bucket IN ('overdue', 'today')
       ORDER BY vf.due_date ASC`,
      organizationId
    ),
    db.all<any>(
      `SELECT pf.project_id, pf.code, pf.name, pf.due, pf.payment_status, c.name AS client_name
       FROM v_project_finance pf JOIN clients c ON c.id = pf.client_id
       WHERE c.organization_id = ? AND pf.due > 0 AND pf.status <> 'Cancelled'
       ORDER BY pf.due DESC`,
      organizationId
    ),
    db.all<any>(
      `SELECT t.id, t.code, t.title, t.due_date, c.name AS client_name
       FROM tasks t
       LEFT JOIN clients c ON c.id = t.client_id
       WHERE t.organization_id = ? AND t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now')`,
      organizationId
    ),
  ]);

  for (const f of overdueFu) {
    const key = `fu-${f.bucket}-${f.id}-${f.due_date}`;
    await db.run(
      `INSERT OR IGNORE INTO notifications (organization_id, dedupe_key, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, '/followups', 0, datetime('now'))`,
      organizationId,
      key,
      f.bucket === 'overdue' ? 'Overdue Follow-up' : 'Follow-up Due Today',
      `${f.bucket === 'overdue' ? 'Overdue' : 'Due Today'}: ${f.client_name}`,
      `${f.next_action || 'Scheduled follow-up'} (${f.due_date})`
    );
  }

  for (const p of duePayments) {
    const key = `pay-due-${p.project_id}-${p.due}`;
    await db.run(
      `INSERT OR IGNORE INTO notifications (organization_id, dedupe_key, type, title, message, link, is_read, created_at)
       VALUES (?, ?, 'Pending Payment', ?, ?, '/payments', 0, datetime('now'))`,
      organizationId,
      key,
      `Payment Due: ₹${Number(p.due).toLocaleString('en-IN')} (${p.client_name})`,
      `${p.name} (${p.code}) — Status: ${p.payment_status}`
    );
  }

  for (const t of overdueTasks) {
    const key = `task-overdue-${t.id}-${t.due_date}`;
    await db.run(
      `INSERT OR IGNORE INTO notifications (organization_id, dedupe_key, type, title, message, link, is_read, created_at)
       VALUES (?, ?, 'Overdue Task', ?, ?, '/tasks', 0, datetime('now'))`,
      organizationId,
      key,
      `Overdue Task: ${t.title}`,
      `${t.code}${t.client_name ? ` • ${t.client_name}` : ''} (Due ${t.due_date})`
    );
  }
}

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  await syncOrganizationNotifications(organizationId);

  const filter = String(req.query.filter || 'all').toLowerCase();
  const where: string[] = ['organization_id = ?'];
  if (filter === 'unread') where.push('is_read = 0');
  else if (filter === 'read') where.push('is_read = 1');

  const [notifications, counts] = await Promise.all([
    db.all(
      `SELECT * FROM notifications WHERE ${where.join(' AND ')} ORDER BY is_read ASC, id DESC LIMIT 200`,
      organizationId
    ),
    db.get<{ total: number; unread: number; read: number }>(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) AS unread,
              COALESCE(SUM(CASE WHEN is_read = 1 THEN 1 ELSE 0 END), 0) AS read
       FROM notifications WHERE organization_id = ?`,
      organizationId
    ),
  ]);

  res.json({
    notifications,
    unreadCount: Number(counts?.unread || 0),
    readCount: Number(counts?.read || 0),
    totalCount: Number(counts?.total || 0),
  });
});

router.post('/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const resRun = await db.run(
    "UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, datetime('now')) WHERE id = ? AND organization_id = ?",
    id,
    req.user!.organization_id
  );
  if (resRun.changes === 0) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }
  res.json({ ok: true });
});

router.patch('/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  const isRead = req.body?.is_read ? 1 : 0;
  const resRun = await db.run(
    `UPDATE notifications SET is_read = ?, read_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
     WHERE id = ? AND organization_id = ?`,
    isRead,
    isRead,
    id,
    req.user!.organization_id
  );
  if (resRun.changes === 0) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }
  res.json({ ok: true });
});

router.post('/mark-all-read', requireAuth, async (req: AuthRequest, res) => {
  await db.run(
    "UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, datetime('now')) WHERE organization_id = ? AND is_read = 0",
    req.user!.organization_id
  );
  res.json({ ok: true, unreadCount: 0 });
});

export default router;
