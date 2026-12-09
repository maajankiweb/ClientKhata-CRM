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

function executeAction(rule: any, clientId: number, userId?: number | null) {
  const actionCfg = parseJson(rule.action_config);
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as any;
  if (!client) return;

  if (rule.action_type === 'create_task') {
    const due = addDaysIso(Number(actionCfg.days_offset ?? 1));
    const title = String(actionCfg.title || `Follow up: ${client.name}`).replace('{{Client Name}}', client.name);
    db.prepare(
      `INSERT INTO tasks (title, description, due_date, priority, status, client_id, assigned_to)
       VALUES (?, ?, ?, ?, 'Todo', ?, ?)`
    ).run(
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
    db.prepare(
      'INSERT INTO followups (client_id, due_date, priority, status, next_action, note) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(clientId, due, actionCfg.priority || 'Medium', 'pending', nextAction, `Automated by rule: ${rule.name}`);
    db.prepare('UPDATE clients SET next_followup_date = ? WHERE id = ?').run(due, clientId);
  } else if (rule.action_type === 'change_status') {
    const targetName = String(actionCfg.to_status || '').trim();
    const st = db.prepare('SELECT id FROM statuses WHERE LOWER(name) = LOWER(?)').get(targetName) as any;
    if (st && st.id !== client.status_id) {
      db.prepare('UPDATE clients SET status_id = ? WHERE id = ?').run(st.id, clientId);
      db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
        clientId,
        'Status Changed',
        `Workflow "${rule.name}" changed status to ${targetName}`,
        userId || null
      );
    }
  } else if (rule.action_type === 'add_activity') {
    const text = String(actionCfg.text || `Workflow rule "${rule.name}" triggered`).replace('{{Client Name}}', client.name);
    db.prepare('INSERT INTO activities (client_id, type, text, created_by) VALUES (?, ?, ?, ?)').run(
      clientId,
      'Note',
      text,
      userId || null
    );
  } else if (rule.action_type === 'show_notification') {
    const title = String(actionCfg.title || rule.name).replace('{{Client Name}}', client.name);
    const msg = String(actionCfg.message || `${client.name} matched rule "${rule.name}"`).replace('{{Client Name}}', client.name);
    db.prepare('INSERT INTO workflow_notifications (rule_id, client_id, title, message) VALUES (?, ?, ?, ?)').run(
      rule.id,
      clientId,
      title,
      msg
    );
  }

  db.prepare("UPDATE workflow_rules SET last_run_at = datetime('now') WHERE id = ?").run(rule.id);
}

export function runWorkflowsForEvent(
  triggerType: 'lead_created' | 'status_changed',
  ctx: { clientId: number; toStatusName?: string; userId?: number | null }
) {
  const rules = db
    .prepare('SELECT * FROM workflow_rules WHERE is_enabled = 1 AND trigger_type = ?')
    .all(triggerType) as any[];

  for (const rule of rules) {
    const cfg = parseJson(rule.trigger_config);
    if (triggerType === 'status_changed' && cfg.to_status) {
      if (String(cfg.to_status).toLowerCase() !== String(ctx.toStatusName || '').toLowerCase()) {
        continue;
      }
    }
    try {
      executeAction(rule, ctx.clientId, ctx.userId);
    } catch {
      // keep user action resilient
    }
  }
}

export function evaluateTimeWorkflows(): number {
  const rules = db
    .prepare(
      "SELECT * FROM workflow_rules WHERE is_enabled = 1 AND trigger_type IN ('followup_overdue','payment_overdue','inactive_days')"
    )
    .all() as any[];

  let triggeredCount = 0;
  const today = new Date().toISOString().slice(0, 10);

  const alreadyRanToday = (ruleId: number, clientId: number): boolean => {
    const n = db
      .prepare(
        "SELECT 1 FROM workflow_notifications WHERE rule_id = ? AND client_id = ? AND date(created_at) = ?"
      )
      .get(ruleId, clientId, today);
    const a = db
      .prepare(
        "SELECT 1 FROM activities WHERE client_id = ? AND date(created_at) = ? AND text LIKE ?"
      )
      .get(clientId, today, `%rule%${ruleId}%`);
    return Boolean(n || a);
  };

  for (const rule of rules) {
    const cfg = parseJson(rule.trigger_config);
    let clientIds: number[] = [];

    if (rule.trigger_type === 'followup_overdue') {
      const rows = db
        .prepare("SELECT DISTINCT client_id FROM followups WHERE status = 'pending' AND due_date < date('now')")
        .all() as { client_id: number }[];
      clientIds = rows.map((r) => r.client_id);
    } else if (rule.trigger_type === 'payment_overdue') {
      const rows = db
        .prepare("SELECT DISTINCT client_id FROM v_project_finance WHERE payment_status = 'Overdue'")
        .all() as { client_id: number }[];
      clientIds = rows.map((r) => r.client_id);
    } else if (rule.trigger_type === 'inactive_days') {
      const days = Math.max(1, Number(cfg.days || 30));
      const rows = db
        .prepare(
          `SELECT c.id FROM clients c JOIN statuses s ON s.id = c.status_id
           WHERE c.archived = 0 AND s.is_closed = 0
             AND COALESCE(c.last_contact_date, date(c.created_at)) <= date('now', ?)`
        )
        .all(`-${days} days`) as { id: number }[];
      clientIds = rows.map((r) => r.id);
    }

    for (const cid of clientIds) {
      if (alreadyRanToday(rule.id, cid)) continue;
      executeAction(rule, cid, null);
      if (rule.action_type !== 'show_notification') {
        db.prepare('INSERT INTO workflow_notifications (rule_id, client_id, title, message, is_read) VALUES (?, ?, ?, ?, 1)').run(
          rule.id,
          cid,
          `Executed: ${rule.name}`,
          `Rule ${rule.id} ran for client #${cid}`
        );
      }
      triggeredCount += 1;
    }
  }

  return triggeredCount;
}
