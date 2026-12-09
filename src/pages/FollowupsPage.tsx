import React, { useEffect, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Clock, ListTodo, MessageCircle, Phone, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, statusColor } from '../lib/format';
import { useFeedback } from '../context/FeedbackContext';
import { BottomSheet, CardSkeleton, PullToRefresh } from '../components/MobileUI';
import type { Client, Followup } from '../types';

function addDaysIso(dateStr: string, days: number): string {
  const base = dateStr ? new Date(`${dateStr.slice(0, 10)}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function SwipeableFollowupCard({
  followup,
  onDone,
  onSnooze,
  children,
}: {
  followup: Followup;
  onDone: () => void;
  onSnooze: () => void;
  children: React.ReactNode;
}) {
  const startX = useRef<number | null>(null);
  const [offsetX, setOffsetX] = useState(0);

  const onTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (startX.current === null) return;
    const dx = e.touches[0].clientX - startX.current;
    if (Math.abs(dx) > 10) {
      setOffsetX(Math.max(-110, Math.min(110, dx)));
    }
  };
  const onTouchEnd = () => {
    if (offsetX >= 68 && followup.status === 'pending') {
      onDone();
    } else if (offsetX <= -68 && followup.status === 'pending') {
      onSnooze();
    }
    startX.current = null;
    setOffsetX(0);
  };

  return (
    <div className="relative rounded-2xl overflow-hidden">
      {offsetX !== 0 && followup.status === 'pending' && (
        <div
          className={`absolute inset-0 flex items-center px-5 text-xs font-bold text-white ${
            offsetX > 0 ? 'bg-emerald-600 justify-start' : 'bg-amber-500 justify-end'
          }`}
        >
          {offsetX > 0 ? 'Release to Mark Done' : 'Release to Snooze +3d'}
        </div>
      )}
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{ transform: offsetX ? `translateX(${offsetX}px)` : undefined }}
        className="relative transition-transform duration-150"
      >
        {children}
      </div>
    </div>
  );
}

export function FollowupsPage({ onOpenWhatsApp }: { onOpenWhatsApp: (target: any) => void }) {
  const { toast } = useFeedback();
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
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

  const load = async () => {
    setLoading(true);
    const q = bucketFilter ? `?bucket=${encodeURIComponent(bucketFilter)}` : '';
    try {
      await Promise.all([
        api<{ followups: Followup[] }>(`/api/followups${q}`).then((r) => setFollowups(r.followups)),
        api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)),
      ]);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [bucketFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/followups', { method: 'POST', body: JSON.stringify(form) });
    toast('Follow-up scheduled');
    setModalOpen(false);
    setForm({ ...form, next_action: '', note: '' });
    load();
  };

  const markStatus = async (id: number, status: string) => {
    await api(`/api/followups/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast('Follow-up marked Done');
    load();
  };

  const snoozeThreeDays = async (f: Followup) => {
    const nextDate = addDaysIso(f.due_date, 3);
    await api(`/api/followups/${f.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ due_date: nextDate }),
    });
    toast(`Snoozed to ${formatDate(nextDate)}`);
    load();
  };

  const handleDelete = async (id: number) => {
    await api(`/api/followups/${id}`, { method: 'DELETE' });
    toast('Follow-up removed', 'info');
    load();
  };

  const overdueCount = followups.filter((f) => f.bucket === 'overdue').length;
  const todayCount = followups.filter((f) => f.bucket === 'today').length;

  const groupedByDate = followups.reduce<Record<string, Followup[]>>((acc, f) => {
    (acc[f.due_date] = acc[f.due_date] || []).push(f);
    return acc;
  }, {});

  return (
    <PullToRefresh onRefresh={load}>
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
        loading ? (
          <CardSkeleton count={4} />
        ) : (
        <div className="space-y-3">
          <div className="md:hidden text-[11px] text-slate-400">
            Tip: Swipe right for Done, swipe left to Snooze +3 days.
          </div>
          {followups.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
              No follow-ups found.
            </div>
          ) : (
            followups.map((f) => {
              const dial = (f.phone || f.whatsapp || '').replace(/[^\d+]/g, '');
              return (
              <SwipeableFollowupCard
                key={f.id}
                followup={f}
                onDone={() => markStatus(f.id, 'completed')}
                onSnooze={() => snoozeThreeDays(f)}
              >
              <div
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
                    Due: {formatDate(f.due_date)} {f.due_time ? `at ${f.due_time}` : ''} • Phone: {f.whatsapp || f.phone || '—'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {dial && (
                    <a
                      href={`tel:${dial}`}
                      className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300 text-xs font-medium"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call
                    </a>
                  )}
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
                      className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 text-xs font-medium cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                  )}
                  {f.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => snoozeThreeDays(f)}
                        className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 text-xs font-medium cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" /> Snooze +3d
                      </button>
                      <button
                        type="button"
                        onClick={() => markStatus(f.id, 'completed')}
                        className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                      </button>
                    </>
                  )}
                  <button onClick={() => handleDelete(f.id)} aria-label="Delete follow-up" className="touch-target p-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer flex items-center justify-center">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              </SwipeableFollowupCard>
              );
            })
          )}
        </div>
        )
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

      <BottomSheet
        open={modalOpen}
        fullScreenMobile
        onClose={() => setModalOpen(false)}
        title="Schedule Follow-up"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="touch-target flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" form="schedule-followup-form" className="touch-target flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer">Save Follow-up</button>
          </div>
        }
      >
        <form id="schedule-followup-form" onSubmit={handleCreate} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Client *</label>
            <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="">-- Select Client --</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Due Date *</label>
              <input type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Next Action</label>
            <input value={form.next_action} onChange={(e) => setForm({ ...form, next_action: e.target.value })} placeholder="Follow-up call or message" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
        </form>
      </BottomSheet>
    </div>
    </PullToRefresh>
  );
}
