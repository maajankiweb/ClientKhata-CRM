import { db } from './db.js';

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function parseJson(raw: string | null | undefined): Record<string, any> {
  if (!raw) return {};
  try {
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

async function executeAction(rule: any, clientId: number, agencyId: number, userId?: number | null) {
  const actionCfg = parseJson(rule.action_config);
  const client = await db.get<any>('SELECT * FROM clients WHERE id = ? AND agency_id = ?', clientId, agencyId);
  if (!client) return;

  if (rule.action_type === 'create_task') {
    const due = addDaysIso(Number(actionCfg.days_offset ?? 1));
    const title = String(actionCfg.title || `Follow up: ${client.name}`).replace('{{Client Name}}', client.name);
    await db.run(
      `INSERT INTO tasks (agency_id, title, description, due_date, priority, status, client_id, assigned_to)
       VALUES (?, ?, ?, ?, ?, 'Todo', ?, ?)`,
      agencyId,
      title,
      `Automated by rule: ${rule.name}`,
      due,
      actionCfg.priority || 'Medium',
      clientId,
      client.assigned_to || userId || null
    );
  } else if (rule.action_type === 'create_followup') {
    const due = addDaysIso(Number(actionCfg.days_offset ?? 1));
    const nextAction = String(actionCfg.next_action || `Follow up with ${client.name}`).replace('{{Client Name}}', client.name);
    await db.run(
      'INSERT INTO followups (agency_id, client_id, due_date, priority, status, next_action, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
      agencyId,
      clientId,
      due,
      actionCfg.priority || 'Medium',
      'pending',
      nextAction,
      `Automated by rule: ${rule.name}`
    );
    await db.run('UPDATE clients SET next_followup_date = ? WHERE id = ? AND agency_id = ?', due, clientId, agencyId);
  } else if (rule.action_type === 'change_status') {
    const targetName = String(actionCfg.to_status || '').trim();
    const st = await db.get<any>(
      'SELECT id FROM statuses WHERE LOWER(name) = LOWER(?) AND (agency_id IS NULL OR agency_id = ?)',
      targetName,
      agencyId
    );
    if (st && st.id !== client.status_id) {
      await db.run('UPDATE clients SET status_id = ? WHERE id = ? AND agency_id = ?', st.id, clientId, agencyId);
      await db.run(
        'INSERT INTO activities (agency_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
        agencyId,
        clientId,
        'Status Changed',
        `Workflow "${rule.name}" changed status to ${targetName}`,
        userId || null
      );
    }
  } else if (rule.action_type === 'add_activity') {
    const text = String(actionCfg.text || `Workflow rule "${rule.name}" triggered`).replace('{{Client Name}}', client.name);
    await db.run(
      'INSERT INTO activities (agency_id, client_id, type, text, created_by) VALUES (?, ?, ?, ?, ?)',
      agencyId,
      clientId,
      'Note',
      text,
      userId || null
    );
  } else if (rule.action_type === 'show_notification') {
    const title = String(actionCfg.title || rule.name).replace('{{Client Name}}', client.name);
    const msg = String(actionCfg.message || `${client.name} matched rule "${rule.name}"`).replace('{{Client Name}}', client.name);
    const today = new Date().toISOString().slice(0, 10);
    await db.run(
      `INSERT OR IGNORE INTO notifications (agency_id, dedupe_key, type, title, message, link, is_read)
       VALUES (?, ?, 'Workflow Automation', ?, ?, '/leads', 0)`,
      agencyId,
      `wf-rule-${rule.id}-client-${clientId}-${today}`,
      title,
      `${client.name}: ${msg}`
    );
  }

  await db.run("UPDATE workflow_rules SET last_run_at = datetime('now') WHERE id = ?", rule.id);
}

export async function runWorkflowsForEvent(
  triggerType: 'lead_created' | 'status_changed',
  ctx: { agencyId: number; clientId: number; toStatusName?: string; userId?: number | null }
) {
  const rules = await db.all<any>(
    'SELECT * FROM workflow_rules WHERE agency_id = ? AND is_enabled = 1 AND trigger_type = ?',
    ctx.agencyId,
    triggerType
  );

  for (const rule of rules) {
    const cfg = parseJson(rule.trigger_config);
    if (triggerType === 'status_changed' && cfg.to_status) {
      if (String(cfg.to_status).toLowerCase() !== String(ctx.toStatusName || '').toLowerCase()) {
        continue;
      }
    }
    try {
      await executeAction(rule, ctx.clientId, ctx.agencyId, ctx.userId);
    } catch {
      // keep user action resilient
    }
  }
}

export async function evaluateTimeWorkflows(agencyId: number): Promise<number> {
  const rules = await db.all<any>(
    "SELECT * FROM workflow_rules WHERE agency_id = ? AND is_enabled = 1 AND trigger_type IN ('followup_overdue','payment_overdue','inactive_days')",
    agencyId
  );

  let triggeredCount = 0;
  const today = new Date().toISOString().slice(0, 10);

  const alreadyRanToday = async (ruleId: number, clientId: number): Promise<boolean> => {
    const n = await db.get(
      'SELECT 1 FROM workflow_notifications WHERE agency_id = ? AND rule_id = ? AND client_id = ? AND date(created_at) = ?',
      agencyId,
      ruleId,
      clientId,
      today
    );
    return Boolean(n);
  };

  for (const rule of rules) {
    const cfg = parseJson(rule.trigger_config);
    let clientIds: number[] = [];

    if (rule.trigger_type === 'followup_overdue') {
      const rows = await db.all<{ client_id: number }>(
        "SELECT DISTINCT client_id FROM followups WHERE agency_id = ? AND status = 'pending' AND due_date < date('now')",
        agencyId
      );
      clientIds = rows.map((r) => r.client_id);
    } else if (rule.trigger_type === 'payment_overdue') {
      const rows = await db.all<{ client_id: number }>(
        `SELECT DISTINCT pf.client_id FROM v_project_finance pf
         JOIN clients c ON c.id = pf.client_id
         WHERE c.agency_id = ? AND pf.payment_status = 'Overdue'`,
        agencyId
      );
      clientIds = rows.map((r) => r.client_id);
    } else if (rule.trigger_type === 'inactive_days') {
      const days = Math.max(1, Number(cfg.days || 30));
      const rows = await db.all<{ id: number }>(
        `SELECT c.id FROM clients c JOIN statuses s ON s.id = c.status_id
         WHERE c.agency_id = ? AND c.archived = 0 AND s.is_closed = 0
           AND COALESCE(c.last_contact_date, date(c.created_at)) <= date('now', ?)`,
        agencyId,
        `-${days} days`
      );
      clientIds = rows.map((r) => r.id);
    }

    for (const cid of clientIds) {
      if (await alreadyRanToday(rule.id, cid)) continue;
      await executeAction(rule, cid, agencyId, null);
      await db.run(
        'INSERT INTO workflow_notifications (agency_id, rule_id, client_id, title, message, is_read) VALUES (?, ?, ?, ?, ?, 1)',
        agencyId,
        rule.id,
        cid,
        `Executed: ${rule.name}`,
        `Rule ${rule.id} ran for client #${cid}`
      );
      triggeredCount += 1;
    }
  }

  return triggeredCount;
}
