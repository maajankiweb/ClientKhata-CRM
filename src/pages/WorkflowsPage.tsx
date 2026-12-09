import React, { useEffect, useState } from 'react';
import { Zap, Plus, Trash2, Play, Code2, Copy, Check, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { StatusItem } from '../types';

interface WorkflowRule {
  id: number;
  name: string;
  trigger_type: string;
  trigger_config: string;
  action_type: string;
  action_config: string;
  is_enabled: number;
  is_default: number;
  last_run_at: string | null;
}

const TRIGGERS = [
  { value: 'lead_created', label: 'Lead Created' },
  { value: 'status_changed', label: 'Status Changed' },
  { value: 'followup_overdue', label: 'Follow-up Overdue' },
  { value: 'payment_overdue', label: 'Payment Overdue' },
  { value: 'inactive_days', label: 'Inactive N Days' },
];

const ACTIONS = [
  { value: 'create_task', label: 'Create Task' },
  { value: 'create_followup', label: 'Create Follow-up' },
  { value: 'change_status', label: 'Change Status' },
  { value: 'add_activity', label: 'Add Activity Note' },
  { value: 'show_notification', label: 'Show Notification' },
];

export function WorkflowsPage() {
  const { user } = useAuth();
  const [rules, setRules] = useState<WorkflowRule[]>([]);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [evalMsg, setEvalMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // New rule builder state
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState('lead_created');
  const [toStatusTrigger, setToStatusTrigger] = useState('Active Client');
  const [inactiveDays, setInactiveDays] = useState(30);
  const [actionType, setActionType] = useState('create_task');
  const [taskTitle, setTaskTitle] = useState('Follow up with {{Client Name}}');
  const [daysOffset, setDaysOffset] = useState(1);
  const [priority, setPriority] = useState('Medium');
  const [targetStatus, setTargetStatus] = useState('Follow-up Required');
  const [activityText, setActivityText] = useState('Automated check-in note for {{Client Name}}');
  const [notifTitle, setNotifTitle] = useState('Workflow Alert');
  const [notifMessage, setNotifMessage] = useState('Action required for {{Client Name}}');
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([
      api<{ rules: WorkflowRule[] }>('/api/workflows').then((r) => setRules(r.rules)),
      api<{ statuses: StatusItem[] }>('/api/clients/statuses').then((r) => setStatuses(r.statuses)),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleRule = async (r: WorkflowRule) => {
    await api(`/api/workflows/${r.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled: r.is_enabled === 1 ? 0 : 1 }),
    });
    load();
  };

  const deleteRule = async (id: number) => {
    if (!confirm('Delete this workflow rule?')) return;
    await api(`/api/workflows/${id}`, { method: 'DELETE' });
    load();
  };

  const evaluateNow = async () => {
    const res = await api<{ triggered: number }>('/api/workflows/evaluate', { method: 'POST' });
    setEvalMsg(`Evaluated time-based rules: ${res.triggered} action(s) triggered.`);
    setTimeout(() => setEvalMsg(''), 4000);
    load();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Rule name is required.');
      return;
    }

    const trigger_config: Record<string, any> = {};
    if (triggerType === 'status_changed') trigger_config.to_status = toStatusTrigger;
    if (triggerType === 'inactive_days') trigger_config.days = Number(inactiveDays || 30);

    const action_config: Record<string, any> = {};
    if (actionType === 'create_task') {
      action_config.title = taskTitle;
      action_config.days_offset = Number(daysOffset || 1);
      action_config.priority = priority;
    } else if (actionType === 'create_followup') {
      action_config.next_action = taskTitle;
      action_config.days_offset = Number(daysOffset || 1);
      action_config.priority = priority;
    } else if (actionType === 'change_status') {
      action_config.to_status = targetStatus;
    } else if (actionType === 'add_activity') {
      action_config.text = activityText;
    } else if (actionType === 'show_notification') {
      action_config.title = notifTitle;
      action_config.message = notifMessage;
    }

    try {
      await api('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          trigger_type: triggerType,
          trigger_config,
          action_type: actionType,
          action_config,
        }),
      });
      setName('');
      load();
    } catch (err: any) {
      setError(err.message || 'Failed to create rule');
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';
  const orgParam = user?.organization_id ? `?org=${user.organization_id}` : '';
  const formUrl = `${origin}/lead-form${orgParam}`;
  const iframeSnippet = `<iframe src="${formUrl}" width="100%" height="620" style="border:0;border-radius:12px;" title="Contact Form"></iframe>`;
  const htmlSnippet = `<form action="${origin}/api/public/lead" method="POST">
  <input type="hidden" name="organization_id" value="${user?.organization_id || ''}" />
  <div style="position:absolute;left:-9999px;"><input name="company_website_hp" tabindex="-1" autocomplete="off" /></div>
  <input name="name" placeholder="Full Name" required />
  <input name="business_name" placeholder="Company" />
  <input name="phone" placeholder="Phone / WhatsApp" />
  <input type="email" name="email" placeholder="Email" />
  <input name="service_required" placeholder="Service Needed" />
  <textarea name="notes" placeholder="Project Details"></textarea>
  <button type="submit">Send Inquiry</button>
</form>`;

  const copy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Workflow Automation & Lead Capture</h1>
          <p className="text-sm text-slate-500">Automate follow-ups, tasks, notifications, and public website lead capture locally.</p>
        </div>
        <button
          onClick={evaluateNow}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 text-emerald-500" /> Run Time Rules Now
        </button>
      </div>

      {evalMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
          {evalMsg}
        </div>
      )}

      {/* Rule Builder */}
      <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="font-semibold text-sm flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-500" /> Create Workflow Rule
        </div>
        {error && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-600">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium mb-1">Rule Name *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Auto-assign proposal task" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">When Trigger Fires</label>
            <select value={triggerType} onChange={(e) => setTriggerType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              {TRIGGERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Perform Action</label>
            <select value={actionType} onChange={(e) => setActionType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
          {triggerType === 'status_changed' && (
            <div>
              <label className="block font-medium mb-1">Target Stage</label>
              <select value={toStatusTrigger} onChange={(e) => setToStatusTrigger(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                {statuses.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
          )}
          {triggerType === 'inactive_days' && (
            <div>
              <label className="block font-medium mb-1">Inactive Days (N)</label>
              <input type="number" min={1} value={inactiveDays} onChange={(e) => setInactiveDays(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
          )}

          {(actionType === 'create_task' || actionType === 'create_followup') && (
            <>
              <div>
                <label className="block font-medium mb-1">{actionType === 'create_task' ? 'Task Title' : 'Next Action'}</label>
                <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block font-medium mb-1">Due In (Days)</label>
                <input type="number" min={0} value={daysOffset} onChange={(e) => setDaysOffset(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block font-medium mb-1">Priority</label>
                <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </>
          )}

          {actionType === 'change_status' && (
            <div>
              <label className="block font-medium mb-1">New Status</label>
              <select value={targetStatus} onChange={(e) => setTargetStatus(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                {statuses.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
          )}

          {actionType === 'add_activity' && (
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Activity Note Text</label>
              <input value={activityText} onChange={(e) => setActivityText(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
          )}

          {actionType === 'show_notification' && (
            <>
              <div>
                <label className="block font-medium mb-1">Notification Title</label>
                <input value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block font-medium mb-1">Notification Message</label>
                <input value={notifMessage} onChange={(e) => setNotifMessage(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
            </>
          )}
        </div>

        <button type="submit" className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Add Workflow Rule
        </button>
      </form>

      {/* Rules List */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Active & Default Rules ({rules.length})
        </div>
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading workflow rules...</div>
        ) : rules.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No workflow rules defined.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {rules.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{r.name}</span>
                    {r.is_default === 1 && (
                      <span className="px-2 py-0.5 text-[10px] rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50">Default</span>
                    )}
                  </div>
                  <div className="text-slate-500 mt-1">
                    Trigger: <code className="font-mono">{r.trigger_type}</code> → Action: <code className="font-mono">{r.action_type}</code>
                    {r.last_run_at ? ` • Last run: ${r.last_run_at}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleRule(r)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      r.is_enabled === 1
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                    }`}
                  >
                    {r.is_enabled === 1 ? 'Enabled' : 'Disabled'}
                  </button>
                  {r.is_default === 0 && (
                    <button onClick={() => deleteRule(r.id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Public Lead Form & Embed Generator */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Code2 className="w-4 h-4 text-indigo-500" /> Public Website Lead Capture Form (Optional)
            </h2>
            <p className="text-slate-500 mt-0.5">
              Submissions create a <strong>New Lead</strong> with source <strong>Website</strong>, protected by a honeypot trap and rate limiting (10 req / 15 min per IP). Requires this server to be reachable from the internet if embedded publicly.
            </p>
          </div>
          <a
            href="/lead-form"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-semibold shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Standalone Form
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Embeddable Iframe Snippet</span>
              <button onClick={() => copy('iframe', iframeSnippet)} className="flex items-center gap-1 text-indigo-600 cursor-pointer">
                {copiedKey === 'iframe' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 overflow-x-auto text-[11px]">{iframeSnippet}</pre>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Direct HTML Form Snippet (with Honeypot)</span>
              <button onClick={() => copy('html', htmlSnippet)} className="flex items-center gap-1 text-indigo-600 cursor-pointer">
                {copiedKey === 'html' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy
              </button>
            </div>
            <pre className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 overflow-x-auto text-[11px]">{htmlSnippet}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
