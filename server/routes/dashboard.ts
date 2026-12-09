import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.get('/overview', requireAuth, (_req, res) => {
  const dash = (db.prepare('SELECT * FROM v_dashboard').get() as any) || {};
  const monthPrefix = new Date().toISOString().slice(0, 7);

  const monthlyRevenue = (
    db.prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE paid_on LIKE ?").get(`${monthPrefix}%`) as any
  ).s;
  const potentialClients = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM clients c JOIN statuses s ON s.id = c.status_id
         WHERE c.archived = 0 AND s.name IN ('Interested','Follow-up Required','Meeting Scheduled','Personally Contacted','Proposal Sent')`
      )
      .get() as any
  ).c;
  const newClientsThisMonth = (
    db.prepare("SELECT COUNT(*) as c FROM clients WHERE archived = 0 AND strftime('%Y-%m', created_at) = ?").get(monthPrefix) as any
  ).c;
  const reportsDelivered = (
    db.prepare("SELECT COUNT(*) as c FROM documents WHERE kind = 'Report'").get() as any
  ).c;

  const projectStatusDist = db.prepare('SELECT status as label, COUNT(*) as value FROM projects GROUP BY status').all();
  const clientCategoryDist = db
    .prepare(
      'SELECT s.name as label, COUNT(*) as value FROM clients c JOIN statuses s ON s.id = c.status_id WHERE c.archived = 0 GROUP BY s.id'
    )
    .all();
  const monthlyRevenueSeries = db.prepare('SELECT month, revenue FROM v_monthly_revenue LIMIT 12').all();
  const clientGrowthSeries = db
    .prepare(
      "SELECT strftime('%Y-%m', created_at) as month, COUNT(*) as count FROM clients WHERE archived = 0 GROUP BY month ORDER BY month ASC LIMIT 12"
    )
    .all();

  const recentActivities = db
    .prepare(
      `SELECT a.*, c.name AS client_name, c.code AS client_code
       FROM activities a JOIN clients c ON c.id = a.client_id
       ORDER BY a.id DESC LIMIT 10`
    )
    .all();

  const upcomingFollowups = db
    .prepare(
      `SELECT vf.*, c.business_name
       FROM v_followups vf
       JOIN clients c ON c.id = vf.client_id
       WHERE vf.status = 'pending'
       ORDER BY vf.due_date ASC LIMIT 8`
    )
    .all();

  const recentClients = db
    .prepare(
      `SELECT c.*, s.name AS status_name
       FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.archived = 0 ORDER BY c.id DESC LIMIT 6`
    )
    .all();

  const recentCompletedProjects = db
    .prepare(
      `SELECT p.*, c.name AS client_name, c.business_name
       FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE p.status = 'Completed' ORDER BY p.completed_date DESC, p.id DESC LIMIT 5`
    )
    .all();

  res.json({
    stats: {
      totalClients: dash.total_clients ?? 0,
      activeClients: dash.active_clients ?? 0,
      completedProjects: dash.completed_projects ?? 0,
      pendingProjects: dash.pending_projects ?? 0,
      newLeads: dash.new_leads ?? 0,
      potentialClients,
      followupsDueToday: dash.followups_today ?? 0,
      overdueFollowups: dash.overdue_followups ?? 0,
      totalRevenue: dash.total_revenue ?? 0,
      pendingPayments: dash.pending_payments ?? 0,
      monthlyRevenue,
      conversionRate: dash.conversion_rate_pct ?? 0,
      newClientsThisMonth,
      reportsDelivered,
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
  });
});

router.get('/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ clients: [], projects: [], followups: [], documents: [] });
    return;
  }
  const like = `%${q}%`;
  const clients = db
    .prepare(
      `SELECT c.id, c.code, c.name, c.business_name, c.city, s.name AS status_name
       FROM clients c JOIN statuses s ON s.id = c.status_id
       WHERE c.name LIKE ? OR c.business_name LIKE ? OR c.phone LIKE ? OR c.city LIKE ? LIMIT 6`
    )
    .all(like, like, like, like);
  const projects = db
    .prepare('SELECT id, code, name, status FROM projects WHERE name LIKE ? OR code LIKE ? LIMIT 6')
    .all(like, like);
  const followups = db
    .prepare('SELECT id, client_name, due_date, bucket FROM v_followups WHERE client_name LIKE ? OR next_action LIKE ? LIMIT 6')
    .all(like, like);
  const documents = db
    .prepare('SELECT id, filename, kind FROM documents WHERE filename LIKE ? LIMIT 6')
    .all(like);

  res.json({ clients, projects, followups, documents });
});

export default router;
