import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, ListTodo, MessageCircle, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, statusColor } from '../lib/format';
import type { Client, Followup } from '../types';

export function FollowupsPage({ onOpenWhatsApp }: { onOpenWhatsApp: (target: any) => void }) {
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [bucketFilter, setBucketFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>({
    client_id: '',
    due_date: new Date().toISOString().slice(0, 10),
    due_time: '10:00',
    priority: 'Medium',
    next_action: '',
    note: '',
  });

  const load = () => {
    const q = bucketFilter ? `?bucket=${encodeURIComponent(bucketFilter)}` : '';
    api<{ followups: Followup[] }>(`/api/followups${q}`).then((r) => setFollowups(r.followups)).catch(() => {});
    api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [bucketFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/followups', { method: 'POST', body: JSON.stringify(form) });
    setModalOpen(false);
    setForm({ ...form, next_action: '', note: '' });
    load();
  };

  const markStatus = async (id: number, status: string) => {
    await api(`/api/followups/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  const handleDelete = async (id: number) => {
    await api(`/api/followups/${id}`, { method: 'DELETE' });
    load();
  };

  const overdueCount = followups.filter((f) => f.bucket === 'overdue').length;
  const todayCount = followups.filter((f) => f.bucket === 'today').length;

  const groupedByDate = followups.reduce<Record<string, Followup[]>>((acc, f) => {
    (acc[f.due_date] = acc[f.due_date] || []).push(f);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Follow-up Management</h1>
          <p className="text-sm text-slate-500">
            <span className="text-rose-600 font-semibold">{overdueCount} Overdue</span> •{' '}
            <span className="text-indigo-600 font-semibold">{todayCount} Due Today</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs">
            <button onClick={() => setView('list')} className={`flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer ${view === 'list' ? 'bg-indigo-600 text-white' : ''}`}>
              <ListTodo className="w-3.5 h-3.5" /> Task List
            </button>
            <button onClick={() => setView('calendar')} className={`flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer ${view === 'calendar' ? 'bg-indigo-600 text-white' : ''}`}>
              <Calendar className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>
          <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
            <Plus className="w-4 h-4" /> Schedule Follow-up
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'All' },
          { key: 'overdue', label: 'Overdue' },
          { key: 'today', label: 'Today' },
          { key: 'upcoming', label: 'Upcoming' },
          { key: 'completed', label: 'Completed' },
          { key: 'not_interested', label: 'Not Interested' },
        ].map((b) => (
          <button
            key={b.key || 'all'}
            onClick={() => setBucketFilter(b.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
              bucketFilter === b.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {view === 'list' ? (
        <div className="space-y-3">
          {followups.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
              No follow-ups found.
            </div>
          ) : (
            followups.map((f) => (
              <div
                key={f.id}
                className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  f.bucket === 'overdue'
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/10'
                    : f.bucket === 'today'
                      ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/30 dark:bg-indigo-950/10'
                      : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{f.client_name}</span>
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(f.bucket)}`}>
                      {f.bucket}
                    </span>
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(f.priority)}`}>
                      {f.priority}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{f.next_action || f.note || 'Follow-up scheduled'}</p>
                  <div className="text-[11px] text-slate-400">
                    Due: {formatDate(f.due_date)} {f.due_time ? `at ${f.due_time}` : ''} • WhatsApp: {f.whatsapp || f.phone || '—'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(f.whatsapp || f.phone) && (
                    <button
                      onClick={() =>
                        onOpenWhatsApp({
                          id: f.client_id,
                          name: f.client_name,
                          business_name: f.business_name,
                          whatsapp: f.whatsapp || f.phone,
                          next_followup_date: f.due_date,
                        })
                      }
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 text-xs font-medium cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                  )}
                  {f.status === 'pending' && (
                    <button
                      onClick={() => markStatus(f.id, 'completed')}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Done
                    </button>
                  )}
                  <button onClick={() => handleDelete(f.id)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(groupedByDate)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, items]) => (
              <div key={date} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-xs text-indigo-600 mb-3">{formatDate(date)} ({items.length})</div>
                <div className="space-y-2">
                  {items.map((f) => (
                    <div key={f.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{f.client_name}</span>
                        <span className={`px-1.5 py-0.5 text-[10px] rounded-full border ${statusColor(f.bucket)}`}>{f.bucket}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5 truncate">{f.next_action}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-base">Schedule Follow-up</h3>
              <button onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Client *</label>
                <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">-- Select Client --</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Due Date *</label>
                  <input type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Priority</label>
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Next Action</label>
                <input value={form.next_action} onChange={(e) => setForm({ ...form, next_action: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save Follow-up</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
