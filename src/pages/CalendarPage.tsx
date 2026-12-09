import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, CheckCircle2, ExternalLink, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import type { CalendarEvent } from '../types';
import type { NavKey } from '../components/Layout';

interface CalendarPageProps {
  onNavigate: (page: NavKey, clientId?: number) => void;
}

const KIND_STYLE: Record<CalendarEvent['kind'], { label: string; pill: string; dot: string }> = {
  followup: {
    label: 'Follow-ups',
    pill: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    dot: 'bg-amber-500',
  },
  meeting: {
    label: 'Meetings',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    dot: 'bg-emerald-500',
  },
  project: {
    label: 'Project Deadlines',
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
    dot: 'bg-indigo-500',
  },
  task: {
    label: 'Tasks',
    pill: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
    dot: 'bg-violet-500',
  },
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CalendarPage({ onNavigate }: CalendarPageProps) {
  const [view, setView] = useState<'agenda' | 'month' | 'week' | 'day'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'agenda' : 'month'
  );
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [enabledKinds, setEnabledKinds] = useState<Record<string, boolean>>({
    followup: true,
    meeting: true,
    project: true,
    task: true,
  });
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const range = useMemo(() => {
    const d = new Date(cursor);
    if (view === 'day') {
      const iso = toIsoDate(d);
      return { start: iso, end: iso };
    }
    if (view === 'week' || view === 'agenda') {
      const start = new Date(d);
      start.setDate(d.getDate() - d.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + (view === 'agenda' ? 29 : 6));
      return { start: toIsoDate(start), end: toIsoDate(end) };
    }
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const end = new Date(last);
    end.setDate(last.getDate() + (6 - last.getDay()));
    return { start: toIsoDate(start), end: toIsoDate(end) };
  }, [cursor, view]);

  const load = () => {
    setLoading(true);
    api<{ events: CalendarEvent[] }>(`/api/calendar?start=${range.start}&end=${range.end}`)
      .then((r) => setEvents(r.events))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [range.start, range.end]);

  const days = useMemo(() => {
    const list: Date[] = [];
    const cur = new Date(range.start + 'T00:00:00');
    const end = new Date(range.end + 'T00:00:00');
    while (cur <= end) {
      list.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return list;
  }, [range]);

  const visibleEvents = events.filter((ev) => enabledKinds[ev.kind]);
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of visibleEvents) {
      const key = ev.date?.slice(0, 10);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ev);
    }
    return map;
  }, [visibleEvents]);

  const shift = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (view === 'month') next.setMonth(next.getMonth() + dir);
    else if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursor(next);
  };

  const markFollowupDone = async (id: number) => {
    await api(`/api/followups/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) });
    setSelectedEvent(null);
    load();
  };

  const markTaskDone = async (id: number) => {
    await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Done' }) });
    setSelectedEvent(null);
    load();
  };

  const headerTitle =
    view === 'month'
      ? cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
      : view === 'week'
        ? `${formatDate(range.start)} — ${formatDate(range.end)}`
        : formatDate(range.start);

  const todayIso = toIsoDate(new Date());

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Calendar</h1>
          <p className="text-sm text-slate-500">Follow-ups, meetings, project deadlines, and tasks in one schedule.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs">
            <button onClick={() => shift(-1)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setCursor(new Date())} className="px-2 py-1 font-medium hover:text-indigo-600 cursor-pointer">
              Today
            </button>
            <button onClick={() => shift(1)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs overflow-x-auto">
            {(['agenda', 'month', 'week', 'day'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setView(m)}
                className={`px-3 py-1.5 rounded-lg capitalize cursor-pointer ${
                  view === m ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="text-sm font-semibold flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-indigo-500" />
          <span>{headerTitle}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(KIND_STYLE) as CalendarEvent['kind'][]).map((k) => {
            const cfg = KIND_STYLE[k];
            const active = enabledKinds[k];
            return (
              <button
                key={k}
                onClick={() => setEnabledKinds((prev) => ({ ...prev, [k]: !prev[k] }))}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border cursor-pointer transition ${
                  active ? cfg.pill : 'opacity-45 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                {cfg.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-400">Loading calendar events...</div>
      ) : view === 'agenda' ? (
        <div className="space-y-3">
          {visibleEvents.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
              No scheduled events in this period.
            </div>
          ) : (
            Array.from(eventsByDate.entries())
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([dateKey, dayEvents]) => (
                <div key={dateKey} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    <span>{formatDate(dateKey)}</span>
                    <span>{dayEvents.length} item(s)</span>
                  </div>
                  <div className="space-y-2">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className={`touch-target w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${KIND_STYLE[ev.kind].pill}`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{ev.title}</div>
                          <div className="text-xs opacity-80 truncate">{ev.subtitle}</div>
                        </div>
                        <span className="text-[11px] font-semibold shrink-0">{ev.time || ev.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
          )}
        </div>
      ) : view === 'day' ? (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          {(eventsByDate.get(range.start) || []).length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">No events scheduled on {formatDate(range.start)}.</p>
          ) : (
            (eventsByDate.get(range.start) || []).map((ev) => (
              <button
                key={ev.id}
                onClick={() => setSelectedEvent(ev)}
                className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${KIND_STYLE[ev.kind].pill}`}
              >
                <div>
                  <div className="font-semibold text-sm">{ev.title}</div>
                  <div className="text-xs opacity-80 mt-0.5">{ev.subtitle}</div>
                </div>
                <span className="text-xs font-medium shrink-0">{ev.time || ev.status}</span>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] font-semibold uppercase text-slate-500">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="p-2.5 text-center">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {days.map((d) => {
              const iso = toIsoDate(d);
              const dayEvents = eventsByDate.get(iso) || [];
              const inMonth = d.getMonth() === cursor.getMonth();
              const isToday = iso === todayIso;
              return (
                <div
                  key={iso}
                  className={`${view === 'week' ? 'min-h-[260px]' : 'min-h-[115px]'} p-2 space-y-1 ${
                    !inMonth && view === 'month' ? 'bg-slate-50/50 dark:bg-slate-950/30 opacity-60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d.getDate()}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] text-slate-400">{dayEvents.length}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayEvents.slice(0, view === 'week' ? 10 : 3).map((ev) => (
                      <button
                        key={ev.id}
                        onClick={() => setSelectedEvent(ev)}
                        className={`w-full text-left px-1.5 py-1 rounded-md border text-[11px] truncate block cursor-pointer hover:opacity-90 ${KIND_STYLE[ev.kind].pill}`}
                        title={`${ev.title} — ${ev.subtitle}`}
                      >
                        {ev.title}
                      </button>
                    ))}
                    {view === 'month' && dayEvents.length > 3 && (
                      <button
                        onClick={() => {
                          setCursor(d);
                          setView('day');
                        }}
                        className="text-[10px] text-indigo-600 hover:underline pl-1 cursor-pointer"
                      >
                        +{dayEvents.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border mb-2 ${KIND_STYLE[selectedEvent.kind].pill}`}>
                  {KIND_STYLE[selectedEvent.kind].label}
                </span>
                <h3 className="text-base font-semibold">{selectedEvent.title}</h3>
                <p className="text-slate-500 mt-0.5">{formatDate(selectedEvent.date)} {selectedEvent.time ? `• ${selectedEvent.time}` : ''}</p>
              </div>
              <button onClick={() => setSelectedEvent(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1.5">
              <div><span className="text-slate-400">Details:</span> {selectedEvent.subtitle}</div>
              <div>
                <span className="text-slate-400">Status:</span>{' '}
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusColor(selectedEvent.status)}`}>
                  {selectedEvent.status}
                </span>
              </div>
              {selectedEvent.kind === 'project' && (
                <div><span className="text-slate-400">Budget:</span> {formatINR(selectedEvent.raw.budget)}</div>
              )}
              {selectedEvent.kind === 'meeting' && selectedEvent.raw.discussion_summary && (
                <div><span className="text-slate-400">Summary:</span> {selectedEvent.raw.discussion_summary}</div>
              )}
              {selectedEvent.kind === 'followup' && selectedEvent.raw.note && (
                <div><span className="text-slate-400">Note:</span> {selectedEvent.raw.note}</div>
              )}
              {selectedEvent.kind === 'task' && selectedEvent.raw.description && (
                <div><span className="text-slate-400">Description:</span> {selectedEvent.raw.description}</div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {selectedEvent.client_id && (
                <button
                  onClick={() => {
                    const cid = selectedEvent.client_id!;
                    setSelectedEvent(null);
                    onNavigate('client-profile', cid);
                  }}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Client
                </button>
              )}
              {selectedEvent.kind === 'followup' && selectedEvent.status === 'pending' && (
                <button
                  onClick={() => markFollowupDone(selectedEvent.rawId)}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Done
                </button>
              )}
              {selectedEvent.kind === 'task' && selectedEvent.status !== 'Done' && (
                <button
                  onClick={() => markTaskDone(selectedEvent.rawId)}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Complete Task
                </button>
              )}
              {selectedEvent.kind === 'project' && (
                <button
                  onClick={() => {
                    setSelectedEvent(null);
                    onNavigate('projects');
                  }}
                  className="px-3 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                >
                  Open Projects
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
