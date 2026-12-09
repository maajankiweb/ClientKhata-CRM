import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, type AuthRequest } from '../auth.js';

const router = Router();

router.get('/overview', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
  const userId = req.user!.id;
  const monthPrefix = new Date().toISOString().slice(0, 7);

  const [
    totalClientsRow,
    activeClientsRow,
    newLeadsRow,
    completedProjectsRow,
    pendingProjectsRow,
    followupsTodayRow,
    overdueFollowupsRow,
    totalRevenueRow,
    pendingPaymentsRow,
    conversionRow,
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
    db.get<any>('SELECT COUNT(*) AS c FROM clients WHERE organization_id = ? AND archived = 0', organizationId),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.organization_id = ? AND c.archived = 0 AND s.name = 'Active Client'",
      organizationId
    ),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.organization_id = ? AND c.archived = 0 AND s.name = 'New Lead'",
      organizationId
    ),
    db.get<any>("SELECT COUNT(*) AS c FROM projects WHERE organization_id = ? AND status = 'Completed'", organizationId),
    db.get<any>("SELECT COUNT(*) AS c FROM projects WHERE organization_id = ? AND status NOT IN ('Completed','Cancelled')", organizationId),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM v_followups vf JOIN clients c ON c.id = vf.client_id WHERE c.organization_id = ? AND vf.bucket = 'today'",
      organizationId
    ),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM v_followups vf JOIN clients c ON c.id = vf.client_id WHERE c.organization_id = ? AND vf.bucket = 'overdue'",
      organizationId
    ),
    db.get<any>(
      'SELECT COALESCE(SUM(pay.amount), 0) AS s FROM payments pay JOIN projects p ON p.id = pay.project_id WHERE p.organization_id = ?',
      organizationId
    ),
    db.get<any>(
      "SELECT COALESCE(SUM(pf.due), 0) AS s FROM v_project_finance pf JOIN projects p ON p.id = pf.project_id WHERE p.organization_id = ? AND pf.status <> 'Cancelled' AND pf.due > 0",
      organizationId
    ),
    db.get<any>(
      `SELECT ROUND(100.0 * SUM(CASE WHEN s.name IN ('Active Client','Completed Client') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS pct
       FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.organization_id = ? AND c.archived = 0`,
      organizationId
    ),
    db.get<any>(
      'SELECT COALESCE(SUM(pay.amount), 0) AS s FROM payments pay JOIN projects p ON p.id = pay.project_id WHERE p.organization_id = ? AND pay.paid_on LIKE ?',
      organizationId,
      `${monthPrefix}%`
    ),
    db.get<any>(
      `SELECT COUNT(*) AS c FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.organization_id = ? AND c.archived = 0 AND s.name IN ('Interested','Follow-up Required','Meeting Scheduled','Personally Contacted','Proposal Sent')`,
      organizationId
    ),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM clients WHERE organization_id = ? AND archived = 0 AND strftime('%Y-%m', created_at) = ?",
      organizationId,
      monthPrefix
    ),
    db.get<any>("SELECT COUNT(*) AS c FROM documents WHERE organization_id = ? AND kind = 'Report'", organizationId),
    db.all('SELECT status AS label, COUNT(*) AS value FROM projects WHERE organization_id = ? GROUP BY status', organizationId),
    db.all(
      'SELECT s.name AS label, COUNT(*) AS value FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.organization_id = ? AND c.archived = 0 GROUP BY s.id',
      organizationId
    ),
    db.all(
      `SELECT strftime('%Y-%m', pay.paid_on) AS month, SUM(pay.amount) AS revenue
       FROM payments pay JOIN projects p ON p.id = pay.project_id
       WHERE p.organization_id = ? AND pay.paid_on IS NOT NULL GROUP BY month ORDER BY month LIMIT 12`,
      organizationId
    ),
    db.all(
      "SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS count FROM clients WHERE organization_id = ? AND archived = 0 GROUP BY month ORDER BY month ASC LIMIT 12",
      organizationId
    ),
    db.all(
      `SELECT a.*, c.name AS client_name, c.code AS client_code
       FROM activities a JOIN clients c ON c.id = a.client_id
       WHERE a.organization_id = ? ORDER BY a.id DESC LIMIT 10`,
      organizationId
    ),
    db.all(
      `SELECT vf.*, c.business_name
       FROM v_followups vf JOIN clients c ON c.id = vf.client_id
       WHERE c.organization_id = ? AND vf.status = 'pending' ORDER BY vf.due_date ASC LIMIT 8`,
      organizationId
    ),
    db.all(
      `SELECT c.*, s.name AS status_name
       FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.organization_id = ? AND c.archived = 0 ORDER BY c.id DESC LIMIT 6`,
      organizationId
    ),
    db.all(
      `SELECT p.*, c.name AS client_name, c.business_name
       FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE p.organization_id = ? AND p.status = 'Completed' ORDER BY p.completed_date DESC, p.id DESC LIMIT 5`,
      organizationId
    ),
    db.all(
      `SELECT t.*, c.name AS client_name, p.name AS project_name,
              CASE WHEN t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now') THEN 1 ELSE 0 END AS is_overdue
       FROM tasks t LEFT JOIN clients c ON c.id = t.client_id LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.organization_id = ? AND t.assigned_to = ? AND t.status <> 'Done'
       ORDER BY CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC, t.due_date ASC, t.id DESC LIMIT 8`,
      organizationId,
      userId
    ),
    db.all(
      `SELECT t.*, c.name AS client_name, p.name AS project_name, u.name AS assigned_name
       FROM tasks t LEFT JOIN clients c ON c.id = t.client_id LEFT JOIN projects p ON p.id = t.project_id LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.organization_id = ? AND t.status <> 'Done' AND t.due_date IS NOT NULL AND t.due_date < date('now')
       ORDER BY t.due_date ASC LIMIT 8`,
      organizationId
    ),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM tasks WHERE organization_id = ? AND assigned_to = ? AND status <> 'Done'",
      organizationId,
      userId
    ),
    db.get<any>(
      "SELECT COUNT(*) AS c FROM tasks WHERE organization_id = ? AND status <> 'Done' AND due_date IS NOT NULL AND due_date < date('now')",
      organizationId
    ),
    db.get<any>(
      `SELECT COALESCE(SUM(c.deal_value), 0) + COALESCE((SELECT SUM(d.deal_value) FROM deals d JOIN statuses sd ON sd.id = d.status_id WHERE d.organization_id = ? AND sd.is_closed = 0), 0) AS v
       FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.organization_id = ? AND c.archived = 0 AND s.is_closed = 0`,
      organizationId,
      organizationId
    ),
  ]);

  res.json({
    stats: {
      totalClients: totalClientsRow?.c ?? 0,
      activeClients: activeClientsRow?.c ?? 0,
      completedProjects: completedProjectsRow?.c ?? 0,
      pendingProjects: pendingProjectsRow?.c ?? 0,
      newLeads: newLeadsRow?.c ?? 0,
      potentialClients: potentialClientsRow?.c ?? 0,
      followupsDueToday: followupsTodayRow?.c ?? 0,
      overdueFollowups: overdueFollowupsRow?.c ?? 0,
      totalRevenue: totalRevenueRow?.s ?? 0,
      pendingPayments: pendingPaymentsRow?.s ?? 0,
      monthlyRevenue: monthlyRevenueRow?.s ?? 0,
      conversionRate: conversionRow?.pct ?? 0,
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

router.get('/search', requireAuth, async (req: AuthRequest, res) => {
  const organizationId = req.user!.organization_id;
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
       WHERE c.organization_id = ? AND (c.name LIKE ? OR c.business_name LIKE ? OR c.phone LIKE ? OR c.city LIKE ?) LIMIT 6`,
      organizationId, like, like, like, like
    ),
    db.all('SELECT id, code, name, status FROM projects WHERE organization_id = ? AND (name LIKE ? OR code LIKE ?) LIMIT 6', organizationId, like, like),
    db.all(
      `SELECT vf.id, vf.client_name, vf.due_date, vf.bucket
       FROM v_followups vf JOIN clients c ON c.id = vf.client_id
       WHERE c.organization_id = ? AND (vf.client_name LIKE ? OR vf.next_action LIKE ?) LIMIT 6`,
      organizationId, like, like
    ),
    db.all('SELECT id, filename, kind FROM documents WHERE organization_id = ? AND filename LIKE ? LIMIT 6', organizationId, like),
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
