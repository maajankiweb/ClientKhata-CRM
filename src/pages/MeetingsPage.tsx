import React, { useEffect, useState } from 'react';
import { MapPin, MessageCircle, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import type { Meeting } from '../types';

export function MeetingsPage({ onOpenWhatsApp }: { onOpenWhatsApp: (target: any) => void }) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>({
    person_name: '',
    business_name: '',
    phone: '',
    whatsapp: '',
    location: '',
    meeting_date: new Date().toISOString().slice(0, 10),
    purpose: '',
    discussion_summary: '',
    interest_level: 'Medium',
    potential_budget: 0,
    next_followup_date: '',
    next_action: '',
  });

  const load = () => {
    api<{ meetings: Meeting[] }>('/api/meetings').then((r) => setMeetings(r.meetings)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/meetings', { method: 'POST', body: JSON.stringify(form) });
    setModalOpen(false);
    load();
  };

  const handleDelete = async (id: number) => {
    await api(`/api/meetings/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Personal Meetings & Offline Visits</h1>
          <p className="text-sm text-slate-500">Log in-person visits. Setting a Next Follow-up Date automatically creates a follow-up task.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
          <Plus className="w-4 h-4" /> Log Personal Visit
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {meetings.length === 0 ? (
          <div className="col-span-full p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
            No personal meetings recorded yet.
          </div>
        ) : (
          meetings.map((m) => (
            <div key={m.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm">{m.person_name} {m.client_code ? <span className="text-xs font-mono text-slate-400">({m.client_code})</span> : null}</div>
                  <div className="text-xs text-slate-500">{m.business_name || 'Individual'}</div>
                </div>
                <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(m.interest_level)}`}>
                  {m.interest_level || 'Medium'} Interest
                </span>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <MapPin className="w-3.5 h-3.5" /> {m.location || '—'} • {formatDate(m.meeting_date)}
                </div>
                <div><strong>Purpose:</strong> {m.purpose || '—'}</div>
                <div><strong>Summary:</strong> {m.discussion_summary || '—'}</div>
                <div><strong>Potential Budget:</strong> {formatINR(m.potential_budget)}</div>
                {m.next_followup_date && (
                  <div className="text-indigo-600 font-medium">Next Follow-up: {formatDate(m.next_followup_date)}</div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                {(m.whatsapp || m.phone) && (
                  <button
                    onClick={() =>
                      onOpenWhatsApp({
                        id: m.client_id,
                        name: m.person_name,
                        business_name: m.business_name,
                        whatsapp: m.whatsapp || m.phone,
                      })
                    }
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 text-xs font-medium cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Follow-up
                  </button>
                )}
                <button onClick={() => handleDelete(m.id)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-base">Record Personal Visit / Meeting</h3>
              <button onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Person's Name *</label>
                  <input required value={form.person_name} onChange={(e) => setForm({ ...form, person_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Business Name</label>
                  <input value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">WhatsApp / Phone (digits w/ country code)</label>
                  <input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value, phone: e.target.value })} placeholder="919876543210" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Location</label>
                  <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Meeting Date *</label>
                  <input type="date" required value={form.meeting_date} onChange={(e) => setForm({ ...form, meeting_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Next Follow-up Date</label>
                  <input type="date" value={form.next_followup_date} onChange={(e) => setForm({ ...form, next_followup_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Interest Level</label>
                  <select value={form.interest_level} onChange={(e) => setForm({ ...form, interest_level: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Potential Budget (₹)</label>
                  <input type="number" value={form.potential_budget} onChange={(e) => setForm({ ...form, potential_budget: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Purpose</label>
                <input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block font-medium mb-1">Discussion Summary</label>
                <textarea rows={3} value={form.discussion_summary} onChange={(e) => setForm({ ...form, discussion_summary: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save Meeting</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
