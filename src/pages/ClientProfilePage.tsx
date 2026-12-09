import React, { useEffect, useState } from 'react';
import { ArrowLeft, MessageCircle, Edit, Trash2, Phone, Mail, MapPin, Plus, FileText, IndianRupee, LifeBuoy } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import { useFeedback } from '../context/FeedbackContext';
import type { Client } from '../types';

interface ClientProfilePageProps {
  clientId: number;
  onBack: () => void;
  onEdit: (client: Client) => void;
  onOpenWhatsApp: (client: Client) => void;
  refreshKey: number;
}

export function ClientProfilePage({ clientId, onBack, onEdit, onOpenWhatsApp, refreshKey }: ClientProfilePageProps) {
  const { toast } = useFeedback();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [noteText, setNoteText] = useState('');
  const [noteType, setNoteType] = useState('Phone Call');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketPriority, setTicketPriority] = useState('Medium');

  const load = () => {
    setLoading(true);
    api(`/api/clients/${clientId}`)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [clientId, refreshKey]);

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await api(`/api/clients/${clientId}/activities`, {
      method: 'POST',
      body: JSON.stringify({ type: noteType, text: noteText }),
    });
    setNoteText('');
    load();
  };

  const handleAddTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim()) return;
    await api('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({ client_id: clientId, subject: ticketSubject.trim(), priority: ticketPriority }),
    });
    setTicketSubject('');
    load();
  };

  const handleDeleteProfile = async () => {
    if (!data?.client) return;
    if (!confirm(`Delete "${data.client.name}" (${data.client.code}) permanently?`)) return;
    try {
      await api(`/api/clients/${data.client.id}`, { method: 'DELETE' });
      toast('Client deleted', 'info');
      onBack();
    } catch (err: any) {
      toast(err.message || 'Failed to delete client', 'error');
    }
  };

  if (loading) return <div className="py-16 text-center text-sm text-slate-400">Loading client profile...</div>;
  if (!data?.client) return <div className="py-16 text-center text-sm text-rose-500">Client not found.</div>;

  const c: Client = data.client;
  const totalBudget = (data.projects || []).reduce((s: number, p: any) => s + Number(p.budget || 0), 0);
  const totalReceived = (data.projects || []).reduce((s: number, p: any) => s + Number(p.received || 0), 0);
  const totalDue = Math.max(0, totalBudget - totalReceived);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold">{c.name}</h1>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{c.code}</span>
              <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${statusColor(c.status_name)}`}>
                {c.status_name}
              </span>
            </div>
            <p className="text-sm text-slate-500">{c.business_name || c.service_required || 'Client Profile'}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={!c.whatsapp && !c.phone}
            onClick={() => onOpenWhatsApp(c)}
            className="touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            <MessageCircle className="w-4 h-4" /> WhatsApp Message
          </button>
          <button onClick={() => onEdit(c)} className="touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer">
            <Edit className="w-4 h-4" /> Edit Profile
          </button>
          <button onClick={handleDeleteProfile} className="touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer">
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <h3 className="font-semibold text-sm mb-2">Contact Information</h3>
          <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-slate-400" /> Phone: {c.phone || '—'}</div>
          <div className="flex items-center gap-2"><MessageCircle className="w-3.5 h-3.5 text-emerald-500" /> WhatsApp: {c.whatsapp || '—'}</div>
          <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-slate-400" /> Email: {c.email || '—'}</div>
          <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-slate-400" /> City: {c.city || c.address || '—'}</div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-500">Source: {c.source}</div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <h3 className="font-semibold text-sm mb-2">Financial Summary</h3>
          <div className="flex justify-between"><span className="text-slate-500">Total Budget</span><span className="font-semibold">{formatINR(totalBudget)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Received</span><span className="font-semibold text-emerald-600">{formatINR(totalReceived)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Pending Due</span><span className="font-bold text-rose-600">{formatINR(totalDue)}</span></div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <h3 className="font-semibold text-sm mb-2">Notes & Dates</h3>
          <div className="flex justify-between"><span className="text-slate-500">Last Contact</span><span>{formatDate(c.last_contact_date)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Next Follow-up</span><span className="font-medium text-indigo-600">{formatDate(c.next_followup_date)}</span></div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 mb-1">Notes:</div>
            <p className="text-slate-700 dark:text-slate-300">{c.notes || 'No notes added.'}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold mb-4">Communication & Activity Timeline</h3>
          <form onSubmit={handleLogActivity} className="flex flex-wrap gap-2 mb-5">
            <select value={noteType} onChange={(e) => setNoteType(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
              <option>Phone Call</option>
              <option>Email</option>
              <option>Proposal Sent</option>
              <option>Personal Meeting</option>
              <option>Note</option>
            </select>
            <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Log a call, proposal, or note..." className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs outline-none" />
            <button type="submit" className="flex items-center gap-1 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Log Activity
            </button>
          </form>

          <div className="space-y-4">
            {(data.activities || []).map((a: any) => (
              <div key={a.id} className="flex gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{a.type}</span>
                    <span className="text-[11px] text-slate-400">{formatDate(a.created_at)}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{a.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-emerald-500" /> Payment History
            </h3>
            <div className="space-y-2 text-xs">
              {(data.payments || []).length === 0 ? (
                <p className="text-slate-400">No payments recorded.</p>
              ) : (
                data.payments.map((p: any) => (
                  <div key={p.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <div>
                      <div className="font-medium">{formatINR(p.amount)}</div>
                      <div className="text-[11px] text-slate-400">{p.project_name} • {p.paid_on ? formatDate(p.paid_on) : 'Date unknown'}</div>
                    </div>
                    <span className="text-[10px] text-slate-500">{p.kind}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" /> Documents ({data.documents?.length || 0})
            </h3>
            <div className="space-y-2 text-xs">
              {(data.documents || []).length === 0 ? (
                <p className="text-slate-400">No documents uploaded.</p>
              ) : (
                data.documents.map((d: any) => (
                  <a key={d.id} href={`/${d.stored_path}`} target="_blank" rel="noreferrer" className="block p-2 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100">
                    <div className="font-medium truncate">{d.filename}</div>
                    <div className="text-[11px] text-slate-400">{d.kind}</div>
                  </a>
                ))
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-amber-500" /> Tickets / Issues ({data.tickets?.length || 0})
            </h3>
            <form onSubmit={handleAddTicket} className="flex gap-1.5 text-xs">
              <input
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="New issue subject..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
              <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">
                Add
              </button>
            </form>
            <div className="space-y-2 text-xs">
              {(data.tickets || []).length === 0 ? (
                <p className="text-slate-400">No support tickets.</p>
              ) : (
                data.tickets.map((t: any) => (
                  <div key={t.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{t.subject}</div>
                      <div className="text-[10px] text-slate-400">{t.code} • {t.priority}</div>
                    </div>
                    <span className={`px-2 py-0.5 text-[10px] rounded-full border shrink-0 ${statusColor(t.status)}`}>{t.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
