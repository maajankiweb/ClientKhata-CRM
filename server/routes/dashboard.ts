import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/overview', requireAuth, async (req: AuthRequest, res) => {
  const dash = (await db.get<any>('SELECT * FROM v_dashboard')) || {};
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const userId = req.user?.id || 0;

  const [
    monthlyRevenueRow,
    potentialClientsRow,
    newClientsRow,
    reportsRow,
    projectStatusDist,
    clientCategoryDist,
    monthlyRevenueSeries,
    clientGrowthSeries,
    recentActivities,
    upcomingFollowups,
    recentClients,
    recentCompletedProjects,
    myTasks,
    overdueTasks,
    myTasksCountRow,
    overdueTasksCountRow,
    pipelineValueRow,
  ] = await Promise.all([
    db.get<any>('SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE paid_on LIKE ?', `${monthPrefix}%`),
    db.get<any>(
      `SELECT COUNT(*) as c FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.archived = 0 AND s.name IN ('Interested','Follow-up Required','Meeting Scheduled','Personally Contacted','Proposal Sent')`
    ),
    db.get<any>("SELECT COUNT(*) as c FROM clients WHERE archived = 0 AND strftime('%Y-%m', created_at) = ?", monthPrefix),
    db.get<any>("SELECT COUNT(*) as c FROM documents WHERE kind = 'Report'"),
    db.all('SELECT status as label, COUNT(*) as value FROM projects GROUP BY status'),
    db.all('SELECT s.name as label, COUNT(*) as value FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.archived = 0 GROUP BY s.id'),
    db.all('SELECT month, revenue FROM v_monthly_revenue LIMIT 12'),
    db.all("SELECT strftime('%Y-%m', created_at) as month, COUNT(*) as count FROM clients WHERE archived = 0 GROUP BY month ORDER BY month ASC LIMIT 12"),
    db.all(
      `SELECT a.*, c.name AS client_name, c.code AS client_code
       FROM activities a JOIN clients c ON c.id = a.client_id
       ORDER BY a.id DESC LIMIT 10`
    ),
    db.all(
      `SELECT vf.*, c.business_name
       FROM v_followups vf JOIN clients c ON c.id = vf.client_id
       WHERE vf.status = 'pending' ORDER BY vf.due_date ASC LIMIT 8`
    ),
    db.all(
      `SELECT c.*, s.name AS status_name
       FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.archived = 0 ORDER BY c.id DESC LIMIT 6`
    ),
    db.all(
      `SELECT p.*, c.name AS client_name, c.business_name
       FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE p.status = 'Completed' ORDER BY p.completed_date DESC, p.id DESC LIMIT 5`
    ),
    db.all(
      `SELECT t.*, c.name AS client_name, p.name AS project_name,
              CASE WHEN t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now') THEN 1 ELSE 0 END AS is_overdue
       FROM tasks t LEFT JOIN clients c ON c.id = t.client_id LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.assigned_to = ? AND t.status <> 'Done'
       ORDER BY CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC, t.due_date ASC, t.id DESC LIMIT 8`,
      userId
    ),
    db.all(
      `SELECT t.*, c.name AS client_name, p.name AS project_name, u.name AS assigned_name
       FROM tasks t LEFT JOIN clients c ON c.id = t.client_id LEFT JOIN projects p ON p.id = t.project_id LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now')
       ORDER BY t.due_date ASC LIMIT 8`
    ),
    db.get<any>("SELECT COUNT(*) as c FROM tasks WHERE assigned_to = ? AND status <> 'Done'", userId),
    db.get<any>("SELECT COUNT(*) as c FROM tasks WHERE status <> 'Done' AND due_date IS NOT NULL AND due_date < date('now')"),
    db.get<any>(
      `SELECT COALESCE(SUM(c.deal_value), 0) + COALESCE((SELECT SUM(d.deal_value) FROM deals d JOIN statuses sd ON sd.id = d.status_id WHERE sd.is_closed = 0), 0) AS v
       FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.archived = 0 AND s.is_closed = 0`
    ),
  ]);

  res.json({
    stats: {
      totalClients: dash.total_clients ?? 0,
      activeClients: dash.active_clients ?? 0,
      completedProjects: dash.completed_projects ?? 0,
      pendingProjects: dash.pending_projects ?? 0,
      newLeads: dash.new_leads ?? 0,
      potentialClients: potentialClientsRow?.c ?? 0,
      followupsDueToday: dash.followups_today ?? 0,
      overdueFollowups: dash.overdue_followups ?? 0,
      totalRevenue: dash.total_revenue ?? 0,
      pendingPayments: dash.pending_payments ?? 0,
      monthlyRevenue: monthlyRevenueRow?.s ?? 0,
      conversionRate: dash.conversion_rate_pct ?? 0,
      newClientsThisMonth: newClientsRow?.c ?? 0,
      reportsDelivered: reportsRow?.c ?? 0,
      myTasksCount: myTasksCountRow?.c ?? 0,
      overdueTasksCount: overdueTasksCountRow?.c ?? 0,
      pipelineValue: pipelineValueRow?.v ?? 0,
    },
    charts: {
      projectStatusDist,
      clientCategoryDist,
      monthlyRevenueSeries,
      clientGrowthSeries,
    },
    recentActivities,
    upcomingFollowups,
    recentClients,
    recentCompletedProjects,
    myTasks,
    overdueTasks,
  });
});

router.get('/search', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ clients: [], projects: [], followups: [], documents: [] });
    return;
  }
  const like = `%${q}%`;
  const [clients, projects, followups, documents] = await Promise.all([
    db.all(
      `SELECT c.id, c.code, c.name, c.business_name, c.city, s.name AS status_name
       FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.name LIKE ? OR c.business_name LIKE ? OR c.phone LIKE ? OR c.city LIKE ? LIMIT 6`,
      like, like, like, like
    ),
    db.all('SELECT id, code, name, status FROM projects WHERE name LIKE ? OR code LIKE ? LIMIT 6', like, like),
    db.all('SELECT id, client_name, due_date, bucket FROM v_followups WHERE client_name LIKE ? OR next_action LIKE ? LIMIT 6', like, like),
    db.all('SELECT id, filename, kind FROM documents WHERE filename LIKE ? LIMIT 6', like),
  ]);

  res.json({ clients, projects, followups, documents });
});

const DEFAULT_DASHBOARD_LAYOUT = {
  kpis: [
    { key: 'totalClients', label: 'Total Clients', visible: true },
    { key: 'activeClients', label: 'Active Clients', visible: true },
    { key: 'completedProjects', label: 'Completed Projects', visible: true },
    { key: 'pendingProjects', label: 'Pending Projects', visible: true },
    { key: 'newLeads', label: 'New Leads', visible: true },
    { key: 'potentialClients', label: 'Potential Clients', visible: true },
    { key: 'followupsDueToday', label: 'Follow-ups Today', visible: true },
    { key: 'overdueFollowups', label: 'Overdue Follow-ups', visible: true },
    { key: 'totalRevenue', label: 'Total Revenue', visible: true },
    { key: 'pendingPayments', label: 'Pending Payments', visible: true },
    { key: 'monthlyRevenue', label: 'Monthly Revenue', visible: true },
    { key: 'conversionRate', label: 'Conversion Rate', visible: true },
    { key: 'newClientsThisMonth', label: 'New This Month', visible: true },
    { key: 'reportsDelivered', label: 'Reports Delivered', visible: true },
    { key: 'pipelineValue', label: 'Pipeline Value', visible: true },
    { key: 'myTasksCount', label: 'My Open Tasks', visible: true },
    { key: 'overdueTasksCount', label: 'Overdue Tasks', visible: true },
  ],
  widgets: [
    { key: 'revenueChart', label: 'Monthly Revenue Analytics', visible: true },
    { key: 'projectDistChart', label: 'Project Status Distribution', visible: true },
    { key: 'myTasks', label: 'My Tasks', visible: true },
    { key: 'overdueTasks', label: 'Overdue Tasks', visible: true },
    { key: 'upcomingFollowups', label: 'Upcoming & Due Follow-ups', visible: true },
    { key: 'recentActivities', label: 'Recent Client Activities', visible: true },
    { key: 'recentClients', label: 'Recently Added Clients', visible: true },
    { key: 'recentCompletedProjects', label: 'Recent Completed Projects', visible: true },
  ],
};

router.get('/layout', requireAuth, async (req: AuthRequest, res) => {
  const row = await db.get<{ config_json?: string }>(
    'SELECT config_json FROM dashboard_layouts WHERE user_id = ?',
    req.user?.id || 0
  );
  if (!row?.config_json) {
    res.json({ layout: DEFAULT_DASHBOARD_LAYOUT });
    return;
  }
  try {
    res.json({ layout: JSON.parse(row.config_json) });
  } catch {
    res.json({ layout: DEFAULT_DASHBOARD_LAYOUT });
  }
});

router.put('/layout', requireAuth, async (req: AuthRequest, res) => {
  const layout = req.body?.layout || DEFAULT_DASHBOARD_LAYOUT;
  if (!req.user?.id) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  await db.run(
    `INSERT INTO dashboard_layouts (user_id, config_json, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET config_json = excluded.config_json, updated_at = datetime('now')`,
    req.user.id,
    JSON.stringify(layout)
  );
  res.json({ layout });
});

export default router;
