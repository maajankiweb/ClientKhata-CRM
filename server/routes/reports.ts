import { Router } from 'express';
import * as XLSX from 'xlsx';
import { db } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

const router = Router();

interface ReportFilters {
  entity?: string;
  dateFrom?: string;
  dateTo?: string;
  source?: string;
  status?: string;
  assigned_to?: string;
  groupBy?: string;
}

async function executeReportQuery(f: ReportFilters, organizationId: number) {
  const entity = f.entity || 'clients';
  const where: string[] = [];
  const params: any[] = [];
  let rows: any[] = [];

  if (entity === 'clients') {
    where.push('c.organization_id = ?');
    params.push(organizationId);
    where.push('c.archived = 0');
    if (f.dateFrom) { where.push('date(c.created_at) >= ?'); params.push(f.dateFrom); }
    if (f.dateTo) { where.push('date(c.created_at) <= ?'); params.push(f.dateTo); }
    if (f.source) { where.push('c.source = ?'); params.push(f.source); }
    if (f.status) { where.push('s.name = ?'); params.push(f.status); }
    if (f.assigned_to) { where.push('c.assigned_to = ?'); params.push(Number(f.assigned_to)); }

    rows = await db.all(
      `SELECT c.id, c.code, c.name, c.business_name, c.city, c.source, s.name AS status,
              COALESCE(u.name, 'Unassigned') AS assigned_user, c.deal_value,
              date(c.created_at) AS created_date, c.next_followup_date
       FROM clients c
       JOIN statuses s ON s.id = c.status_id
       LEFT JOIN users u ON u.id = c.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY c.id DESC`,
      ...params
    );
  } else if (entity === 'deals') {
    where.push('d.organization_id = ?');
    params.push(organizationId);
    if (f.dateFrom) { where.push('date(d.created_at) >= ?'); params.push(f.dateFrom); }
    if (f.dateTo) { where.push('date(d.created_at) <= ?'); params.push(f.dateTo); }
    if (f.source) { where.push('c.source = ?'); params.push(f.source); }
    if (f.status) { where.push('s.name = ?'); params.push(f.status); }
    if (f.assigned_to) { where.push('d.assigned_to = ?'); params.push(Number(f.assigned_to)); }

    rows = await db.all(
      `SELECT d.id, d.code, d.title, c.name AS client_name, c.source, d.service, s.name AS status,
              d.deal_value, d.probability, d.expected_close_date,
              COALESCE(u.name, 'Unassigned') AS assigned_user, date(d.created_at) AS created_date
       FROM deals d
       JOIN clients c ON c.id = d.client_id
       JOIN statuses s ON s.id = d.status_id
       LEFT JOIN users u ON u.id = d.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY d.id DESC`,
      ...params
    );
  } else if (entity === 'projects') {
    where.push('p.organization_id = ?');
    params.push(organizationId);
    if (f.dateFrom) { where.push('COALESCE(p.start_date, date(p.created_at)) >= ?'); params.push(f.dateFrom); }
    if (f.dateTo) { where.push('COALESCE(p.start_date, date(p.created_at)) <= ?'); params.push(f.dateTo); }
    if (f.source) { where.push('c.source = ?'); params.push(f.source); }
    if (f.status) { where.push('p.status = ?'); params.push(f.status); }
    if (f.assigned_to) { where.push('p.assigned_to = ?'); params.push(Number(f.assigned_to)); }

    rows = await db.all(
      `SELECT p.id, p.code, p.name, c.name AS client_name, c.source, p.status, p.budget,
              COALESCE(pf.received, 0) AS received, COALESCE(pf.due, 0) AS due,
              p.progress, p.start_date, p.deadline, COALESCE(u.name, 'Unassigned') AS assigned_user
       FROM projects p
       JOIN clients c ON c.id = p.client_id
       LEFT JOIN v_project_finance pf ON pf.project_id = p.id
       LEFT JOIN users u ON u.id = p.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY p.id DESC`,
      ...params
    );
  } else if (entity === 'payments') {
    where.push('pay.organization_id = ?');
    params.push(organizationId);
    if (f.dateFrom) { where.push('COALESCE(pay.paid_on, date(pay.created_at)) >= ?'); params.push(f.dateFrom); }
    if (f.dateTo) { where.push('COALESCE(pay.paid_on, date(pay.created_at)) <= ?'); params.push(f.dateTo); }
    if (f.source) { where.push('c.source = ?'); params.push(f.source); }
    if (f.status) { where.push('pay.method = ?'); params.push(f.status); }

    rows = await db.all(
      `SELECT pay.id, c.name AS client_name, c.source, p.name AS project_name, pay.amount,
              COALESCE(pay.method, 'Other') AS status, pay.kind, COALESCE(pay.paid_on, date(pay.created_at)) AS paid_on,
              strftime('%Y-%m', COALESCE(pay.paid_on, pay.created_at)) AS month
       FROM payments pay
       JOIN projects p ON p.id = pay.project_id
       JOIN clients c ON c.id = p.client_id
       WHERE ${where.join(' AND ')}
       ORDER BY pay.id DESC`,
      ...params
    );
  } else if (entity === 'tasks') {
    where.push('t.organization_id = ?');
    params.push(organizationId);
    if (f.dateFrom) { where.push('COALESCE(t.due_date, date(t.created_at)) >= ?'); params.push(f.dateFrom); }
    if (f.dateTo) { where.push('COALESCE(t.due_date, date(t.created_at)) <= ?'); params.push(f.dateTo); }
    if (f.status) { where.push('t.status = ?'); params.push(f.status); }
    if (f.assigned_to) { where.push('t.assigned_to = ?'); params.push(Number(f.assigned_to)); }

    rows = await db.all(
      `SELECT t.id, t.code, t.title, t.priority, t.status, t.due_date,
              COALESCE(c.name, '—') AS client_name, COALESCE(u.name, 'Unassigned') AS assigned_user
       FROM tasks t
       LEFT JOIN clients c ON c.id = t.client_id
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE ${where.join(' AND ')}
       ORDER BY t.id DESC`,
      ...params
    );
  } else if (entity === 'invoices') {
    where.push('i.organization_id = ?');
    params.push(organizationId);
    if (f.dateFrom) { where.push('i.issue_date >= ?'); params.push(f.dateFrom); }
    if (f.dateTo) { where.push('i.issue_date <= ?'); params.push(f.dateTo); }
    if (f.status) { where.push('i.status = ?'); params.push(f.status); }
    if (f.source) { where.push('c.source = ?'); params.push(f.source); }

    rows = await db.all(
      `SELECT i.id, i.number, i.doc_type, c.name AS client_name, c.source, i.status,
              i.issue_date, i.due_date, i.subtotal, i.tax_total, i.discount, i.total
       FROM invoices i
       JOIN clients c ON c.id = i.client_id
       WHERE ${where.join(' AND ')}
       ORDER BY i.id DESC`,
      ...params
    );
  }

  const groupField = f.groupBy || (entity === 'payments' ? 'month' : 'status');
  const metricField =
    entity === 'payments'
      ? 'amount'
      : entity === 'invoices'
        ? 'total'
        : entity === 'projects'
          ? 'budget'
          : entity === 'deals'
            ? 'deal_value'
            : null;

  const groupedMap = new Map<string, { label: string; count: number; value: number }>();
  for (const r of rows) {
    const label = String(r[groupField] || 'Unspecified');
    const prev = groupedMap.get(label) || { label, count: 0, value: 0 };
    prev.count += 1;
    prev.value += metricField ? Number(r[metricField] || 0) : 1;
    groupedMap.set(label, prev);
  }

  const series = Array.from(groupedMap.values());
  const totalAmount = metricField ? rows.reduce((s, r) => s + Number(r[metricField] || 0), 0) : rows.length;
  return { rows, series, totalCount: rows.length, totalAmount, metricField };
}

router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const reports = await db.all(
    `SELECT r.*, u.name AS creator_name
     FROM saved_reports r LEFT JOIN users u ON u.id = r.created_by
     WHERE r.organization_id = ?
     ORDER BY r.id DESC`,
    req.user!.organization_id
  );
  res.json({ reports });
});

router.post('/run', requireAuth, async (req: AuthRequest, res) => {
  const filters: ReportFilters = req.body || {};
  res.json(await executeReportQuery(filters, req.user!.organization_id));
});

router.post('/', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  const b = req.body || {};
  if (!b.name || !String(b.name).trim()) {
    res.status(400).json({ error: 'Report name is required' });
    return;
  }
  const result = await db.run(
    'INSERT INTO saved_reports (organization_id, name, entity, filters_json, chart_type, group_by, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    req.user!.organization_id,
    String(b.name).trim(),
    b.entity || 'clients',
    JSON.stringify(b.filters || {}),
    b.chart_type || 'bar',
    b.group_by || 'status',
    req.user?.id || null
  );
  const report = await db.get('SELECT * FROM saved_reports WHERE id = ?', result.lastInsertRowid);
  res.status(201).json({ report });
});

router.delete('/:id', requireAuth, requireRole('member'), async (req: AuthRequest, res) => {
  await db.run('DELETE FROM saved_reports WHERE id = ? AND organization_id = ?', String(req.params.id), req.user!.organization_id);
  res.json({ ok: true });
});

router.get('/export', requireAuth, async (req: AuthRequest, res) => {
  const q = req.query as Record<string, string>;
  const format = q.format === 'csv' ? 'csv' : 'xlsx';
  const result = await executeReportQuery(
    {
      entity: q.entity || 'clients',
      dateFrom: q.dateFrom || '',
      dateTo: q.dateTo || '',
      source: q.source || '',
      status: q.status || '',
      assigned_to: q.assigned_to || '',
      groupBy: q.groupBy || 'status',
    },
    req.user!.organization_id
  );

  const ws = XLSX.utils.json_to_sheet(result.rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="report-${q.entity || 'clients'}.csv"`);
    res.send(XLSX.utils.sheet_to_csv(ws));
  } else {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="report-${q.entity || 'clients'}.xlsx"`);
    res.send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }
});

export default router;
