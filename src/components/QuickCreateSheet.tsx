import React, { useEffect, useState } from 'react';
import { CalendarClock, FolderKanban, IndianRupee, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useFeedback } from '../context/FeedbackContext';
import { BottomSheet } from './MobileUI';
import type { Client, Project } from '../types';

export type QuickCreateMode = 'menu' | 'followup' | 'project' | 'payment' | null;

interface QuickCreateSheetProps {
  mode: QuickCreateMode;
  onChangeMode: (m: QuickCreateMode) => void;
  onOpenNewClient: () => void;
  onCreated: () => void;
}

export function QuickCreateSheet({ mode, onChangeMode, onOpenNewClient, onCreated }: QuickCreateSheetProps) {
  const { toast } = useFeedback();
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [saving, setSaving] = useState(false);

  const [fuForm, setFuForm] = useState({
    client_id: '',
    due_date: new Date().toISOString().slice(0, 10),
    due_time: '10:00',
    priority: 'Medium',
    next_action: '',
  });
  const [projForm, setProjForm] = useState({
    client_id: '',
    name: '',
    budget: '',
    deadline: '',
    status: 'In Progress',
  });
  const [payForm, setPayForm] = useState({
    project_id: '',
    amount: '',
    paid_on: new Date().toISOString().slice(0, 10),
    method: 'UPI',
    note: '',
  });

  useEffect(() => {
    if (!mode || mode === 'menu') return;
    if (mode === 'followup' || mode === 'project') {
      api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients || [])).catch(() => {});
    }
    if (mode === 'payment') {
      api<{ projects: Project[] }>('/api/projects').then((r) => setProjects(r.projects || [])).catch(() => {});
    }
  }, [mode]);

  if (!mode) return null;

  if (mode === 'menu') {
    const actions = [
      {
        label: 'New Lead / Client',
        sub: 'Add lead contact & WhatsApp',
        icon: UserPlus,
        color: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
        onClick: () => {
          onChangeMode(null);
          onOpenNewClient();
        },
      },
      {
        label: 'New Follow-up',
        sub: 'Schedule call or reminder',
        icon: CalendarClock,
        color: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
        onClick: () => onChangeMode('followup'),
      },
      {
        label: 'New Project',
        sub: 'Track deliverable & budget',
        icon: FolderKanban,
        color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
        onClick: () => onChangeMode('project'),
      },
      {
        label: 'New Payment',
        sub: 'Log advance or invoice paid',
        icon: IndianRupee,
        color: 'bg-violet-100 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
        onClick: () => onChangeMode('payment'),
      },
    ];

    return (
      <BottomSheet open onClose={() => onChangeMode(null)} title="Quick Add" subtitle="Choose what to record">
        <div className="grid grid-cols-1 gap-2.5">
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                onClick={a.onClick}
                className="touch-target w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left cursor-pointer"
              >
                <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${a.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{a.label}</div>
                  <div className="text-xs text-slate-500">{a.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    );
  }

  const submitFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/followups', { method: 'POST', body: JSON.stringify(fuForm) });
      toast('Follow-up scheduled');
      onChangeMode(null);
      onCreated();
    } catch (err: any) {
      toast(err.message || 'Failed to schedule follow-up', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ ...projForm, budget: Number(projForm.budget || 0) }),
      });
      toast('Project created');
      onChangeMode(null);
      onCreated();
    } catch (err: any) {
      toast(err.message || 'Failed to create project', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/payments', {
        method: 'POST',
        body: JSON.stringify({ ...payForm, amount: Number(payForm.amount || 0), kind: 'payment' }),
      });
      toast('Payment recorded');
      onChangeMode(null);
      onCreated();
    } catch (err: any) {
      toast(err.message || 'Failed to record payment', 'error');
    } finally {
      setSaving(false);
    }
  };

  const formId = `quick-${mode}-form`;
  const titleMap = {
    followup: 'New Follow-up',
    project: 'New Project',
    payment: 'Record Payment',
  };

  return (
    <BottomSheet
      open
      fullScreenMobile
      onClose={() => onChangeMode(null)}
      title={titleMap[mode]}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onChangeMode(null)}
            className="touch-target flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="touch-target flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      }
    >
      {mode === 'followup' && (
        <form id={formId} onSubmit={submitFollowup} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Client *</label>
            <select
              required
              value={fuForm.client_id}
              onChange={(e) => setFuForm({ ...fuForm, client_id: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Select Client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={fuForm.due_date}
                onChange={(e) => setFuForm({ ...fuForm, due_date: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Priority</label>
              <select
                value={fuForm.priority}
                onChange={(e) => setFuForm({ ...fuForm, priority: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Next Action *</label>
            <input
              required
              placeholder="e.g. Call regarding proposal"
              value={fuForm.next_action}
              onChange={(e) => setFuForm({ ...fuForm, next_action: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
        </form>
      )}

      {mode === 'project' && (
        <form id={formId} onSubmit={submitProject} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Client *</label>
            <select
              required
              value={projForm.client_id}
              onChange={(e) => setProjForm({ ...projForm, client_id: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Select Client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Project Title *</label>
            <input
              required
              placeholder="e.g. Website Redesign"
              value={projForm.name}
              onChange={(e) => setProjForm({ ...projForm, name: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Budget (₹)</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                placeholder="25000"
                value={projForm.budget}
                onChange={(e) => setProjForm({ ...projForm, budget: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Deadline</label>
              <input
                type="date"
                value={projForm.deadline}
                onChange={(e) => setProjForm({ ...projForm, deadline: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
        </form>
      )}

      {mode === 'payment' && (
        <form id={formId} onSubmit={submitPayment} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Project *</label>
            <select
              required
              value={payForm.project_id}
              onChange={(e) => setPayForm({ ...payForm, project_id: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Select Project...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.client_name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Amount (₹) *</label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                required
                placeholder="10000"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Paid Date *</label>
              <input
                type="date"
                required
                value={payForm.paid_on}
                onChange={(e) => setPayForm({ ...payForm, paid_on: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Method</label>
            <select
              value={payForm.method}
              onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Cheque">Cheque</option>
            </select>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
