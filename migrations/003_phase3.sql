-- Phase 3 Migration: Workflow Rules & Workflow Notifications

CREATE TABLE IF NOT EXISTS workflow_rules (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL UNIQUE,
  trigger_type   TEXT NOT NULL CHECK (trigger_type IN ('lead_created','status_changed','followup_overdue','payment_overdue','inactive_days')),
  trigger_config TEXT NOT NULL DEFAULT '{}',
  action_type    TEXT NOT NULL CHECK (action_type IN ('create_task','create_followup','change_status','add_activity','show_notification')),
  action_config  TEXT NOT NULL DEFAULT '{}',
  is_enabled     INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0,1)),
  is_default     INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  last_run_at    TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workflow_notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id    INTEGER REFERENCES workflow_rules(id) ON DELETE CASCADE,
  client_id  INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  is_read    INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO workflow_rules (id, name, trigger_type, trigger_config, action_type, action_config, is_enabled, is_default) VALUES
  (1, 'Welcome Follow-up on New Lead', 'lead_created', '{}', 'create_followup', '{"days_offset":1,"priority":"High","next_action":"Initial discovery call"}', 1, 1),
  (2, 'Kickoff Task for Active Client', 'status_changed', '{"to_status":"Active Client"}', 'create_task', '{"title":"Client kickoff & onboarding checklist","priority":"High","days_offset":2}', 1, 1),
  (3, 'Notify on Overdue Follow-up', 'followup_overdue', '{}', 'show_notification', '{"title":"Overdue Follow-up Alert","message":"Client has an overdue follow-up scheduled."}', 1, 1),
  (4, 'Note on Inactive Lead (30 Days)', 'inactive_days', '{"days":30}', 'add_activity', '{"text":"Lead inactive for 30+ days — consider sending re-engagement WhatsApp."}', 1, 1);
