import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, CheckCircle2, ExternalLink, Download, Link2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import { useFeedback } from '../context/FeedbackContext';
import { BottomSheet } from '../components/MobileUI';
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
  google: {
    label: 'Google Calendar',
    pill: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
    dot: 'bg-sky-500',
  },
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildGoogleCalendarTemplateUrl(ev: CalendarEvent): string {
  const cleanDate = (ev.date || new Date().toISOString().slice(0, 10)).replace(/-/g, '').slice(0, 8);
  const nextDayDate = (() => {
    const base = new Date(`${ev.date?.slice(0, 10) || new Date().toISOString().slice(0, 10)}T00:00:00`);
    base.setDate(base.getDate() + 1);
    return toIsoDate(base).replace(/-/g, '');
  })();

  let dates = `${cleanDate}/${nextDayDate}`;
  if (ev.time && /^\d{2}:\d{2}/.test(ev.time)) {
    const hhmm = ev.time.replace(':', '').slice(0, 4);
    const endHour = String((Number(hhmm.slice(0, 2)) + 1) % 24).padStart(2, '0');
    dates = `${cleanDate}T${hhmm}00/${cleanDate}T${endHour}${hhmm.slice(2, 4)}00`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates,
    details: `${ev.subtitle}${ev.status ? ` (Status: ${ev.status})` : ''} — ClientKhata CRM`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function CalendarPage({ onNavigate }: CalendarPageProps) {
  const { toast } = useFeedback();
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
    google: true,
  });
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  // Google Calendar sync modal state
  const [googleOpen, setGoogleOpen] = useState(false);
  const [icsUrl, setIcsUrl] = useState('');
  const [importedCount, setImportedCount] = useState(0);
  const [icsFileText, setIcsFileText] = useState<string | undefined>(undefined);
  const [savingGoogle, setSavingGoogle] = useState(false);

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

  const openGoogleModal = async () => {
    setGoogleOpen(true);
    setIcsFileText(undefined);
    try {
      const cfg = await api<{ icsUrl: string; importedCount: number }>('/api/calendar/google-config');
      setIcsUrl(cfg.icsUrl || '');
      setImportedCount(cfg.importedCount || 0);
    } catch {
      // ignore
    }
  };

  const saveGoogleConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoogle(true);
    try {
      await api('/api/calendar/google-config', {
        method: 'PUT',
        body: JSON.stringify({
          icsUrl: icsUrl.trim(),
          ...(icsFileText !== undefined ? { icsText: icsFileText } : {}),
        }),
      });
      toast('Google Calendar sync updated');
      setGoogleOpen(false);
      load();
    } catch (err: any) {
      toast(err.message || 'Failed to save Google Calendar settings', 'error');
    } finally {
      setSavingGoogle(false);
    }
  };

  const disconnectGoogle = async () => {
    await api('/api/calendar/google-config', {
      method: 'PUT',
      body: JSON.stringify({ icsUrl: '', icsText: '' }),
    });
    setIcsUrl('');
    setImportedCount(0);
    toast('Google Calendar disconnected', 'info');
    setGoogleOpen(false);
    load();
  };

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
    toast('Follow-up completed');
    load();
  };

  const markTaskDone = async (id: number) => {
    await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Done' }) });
    setSelectedEvent(null);
    toast('Task completed');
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
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Calendar & Google Calendar</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Follow-ups, meetings, project deadlines, tasks, and optional Google Calendar events in one schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openGoogleModal}
            className="touch-target flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" /> Google Calendar
          </button>

          <a
            href="/api/calendar/ics"
            className="touch-target flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" /> Export .ics
          </a>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs">
            <button onClick={() => shift(-1)} aria-label="Previous period" className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setCursor(new Date())} className="px-2 py-1 font-medium hover:text-indigo-600 cursor-pointer">
              Today
            </button>
            <button onClick={() => shift(1)} aria-label="Next period" className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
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
      <BottomSheet
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.title || 'Event'}
        subtitle={
          selectedEvent ? `${formatDate(selectedEvent.date)}${selectedEvent.time ? ` • ${selectedEvent.time}` : ''}` : undefined
        }
      >
        {selectedEvent && (
          <div className="space-y-4 text-xs">
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${KIND_STYLE[selectedEvent.kind].pill}`}>
              {KIND_STYLE[selectedEvent.kind].label}
            </span>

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

            <div className="flex flex-wrap gap-2">
              {selectedEvent.kind !== 'google' && (
                <a
                  href={buildGoogleCalendarTemplateUrl(selectedEvent)}
                  target="_blank"
                  rel="noreferrer"
                  className="touch-target inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Add to Google Calendar
                </a>
              )}
              {selectedEvent.client_id && (
                <button
                  onClick={() => {
                    const cid = selectedEvent.client_id!;
                    setSelectedEvent(null);
                    onNavigate('client-profile', cid);
                  }}
                  className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Client
                </button>
              )}
              {selectedEvent.kind === 'followup' && selectedEvent.status === 'pending' && (
                <button
                  onClick={() => markFollowupDone(selectedEvent.rawId)}
                  className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Done
                </button>
              )}
              {selectedEvent.kind === 'task' && selectedEvent.status !== 'Done' && (
                <button
                  onClick={() => markTaskDone(selectedEvent.rawId)}
                  className="touch-target flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer"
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
                  className="touch-target px-3 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer"
                >
                  Open Projects
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Google Calendar Integration BottomSheet */}
      <BottomSheet
        open={googleOpen}
        fullScreenMobile
        onClose={() => setGoogleOpen(false)}
        title="Google Calendar Integration"
        subtitle="Sync events or export your CRM schedule"
        footer={
          <div className="flex gap-2">
            {(icsUrl || importedCount > 0) && (
              <button
                type="button"
                onClick={disconnectGoogle}
                className="touch-target px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-semibold cursor-pointer"
              >
                Disconnect
              </button>
            )}
            <button type="button" onClick={() => setGoogleOpen(false)} className="touch-target flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="google-cal-form" disabled={savingGoogle} className="touch-target flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
              {savingGoogle ? 'Saving...' : 'Save Sync'}
            </button>
          </div>
        }
      >
        <form id="google-cal-form" onSubmit={saveGoogleConfig} className="space-y-5 text-xs">
          <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
            <div className="font-bold text-sky-900 dark:text-sky-200">Option 1 — Add CRM Events to Google Calendar</div>
            <p className="text-slate-600 dark:text-slate-300">
              Click any follow-up, meeting, task, or project deadline and press <strong>Add to Google Calendar</strong>, or download an <code className="font-mono">.ics</code> file to import into Google Calendar.
            </p>
            <a
              href="/api/calendar/ics"
              className="touch-target inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 text-white font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Download CRM Schedule (.ics)
            </a>
          </div>

          <div className="space-y-2">
            <label className="block font-bold text-slate-800 dark:text-slate-200">
              Option 2 — Sync Your Google Calendar Into ClientKhata (iCal Secret URL)
            </label>
            <p className="text-slate-500">
              In Google Calendar → Settings → Select your calendar → Integrate calendar → copy <strong>Secret address in iCal format</strong> (`https://calendar.google.com/calendar/ical/.../basic.ics`).
            </p>
            <input
              type="url"
              placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
              value={icsUrl}
              onChange={(e) => setIcsUrl(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="block font-bold text-slate-800 dark:text-slate-200">
              Option 3 — Offline .ics Import from Google Calendar
            </label>
            <p className="text-slate-500">
              Upload a <code className="font-mono">.ics</code> file exported from Google Calendar (works completely offline without external network calls).
              {importedCount > 0 && <span className="ml-1 font-semibold text-emerald-600">({importedCount} imported events active)</span>}
            </p>
            <input
              type="file"
              accept=".ics,text/calendar"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setIcsFileText(await file.text());
              }}
              className="w-full"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
