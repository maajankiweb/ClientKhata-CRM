import React, { useEffect, useState } from 'react';
import { LifeBuoy, Plus, Search, Edit, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, statusColor } from '../lib/format';
import type { Client, TicketRecord, User } from '../types';

const TICKET_STATUSES: TicketRecord['status'][] = ['Open', 'In Progress', 'Waiting on Client', 'Resolved', 'Closed'];
const TICKET_PRIORITIES: TicketRecord['priority'][] = ['Low', 'Medium', 'High', 'Urgent'];

export function TicketsPage() {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [clientFilter, setClientFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TicketRecord | null>(null);
  const [form, setForm] = useState<any>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (clientFilter) params.set('client_id', clientFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (priorityFilter) params.set('priority', priorityFilter);
    if (search) params.set('search', search);
    api<{ tickets: TicketRecord[] }>(`/api/tickets?${params.toString()}`)
      .then((r) => setTickets(r.tickets))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    Promise.all([
      api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)),
      api<{ users: User[] }>('/api/auth/users').then((r) => setUsers(r.users)),
    ]).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [clientFilter, statusFilter, priorityFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      client_id: clients[0]?.id || '',
      subject: '',
      description: '',
      priority: 'Medium',
      status: 'Open',
      assigned_to: '',
      resolved_date: '',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (t: TicketRecord) => {
    setEditing(t);
    setForm({ ...t, assigned_to: t.assigned_to || '', resolved_date: t.resolved_date || '' });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.client_id || !form.subject?.trim()) {
      setError('Client and Subject are required.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api(`/api/tickets/${editing.id}`, { method: 'PATCH', body: JSON.stringify(form) });
      } else {
        await api('/api/tickets', { method: 'POST', body: JSON.stringify(form) });
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      setError(err.message || 'Failed to save ticket');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: number, status: TicketRecord['status']) => {
    await api(`/api/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this ticket?')) return;
    await api(`/api/tickets/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Support Tickets & Issues</h1>
          <p className="text-sm text-slate-500">Track client support requests, bugs, priorities, ownership, and resolution dates.</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Ticket
        </button>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tickets, codes, clients..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none"
          />
        </div>
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
          <option value="">All Clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
          <option value="">All Statuses</option>
          {TICKET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
          <option value="">All Priorities</option>
          {TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
              <th className="p-3">Ticket</th>
              <th className="p-3">Client</th>
              <th className="p-3">Priority</th>
              <th className="p-3">Assigned</th>
              <th className="p-3">Resolved Date</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">Loading tickets...</td></tr>
            ) : tickets.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-slate-400">
                  <LifeBuoy className="w-7 h-7 mx-auto mb-2 text-indigo-400" />
                  No support tickets yet.
                </td>
              </tr>
            ) : (
              tickets.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-3">
                    <div className="font-semibold">{t.subject}</div>
                    <div className="text-[11px] text-slate-400">{t.code} {t.description ? `• ${t.description}` : ''}</div>
                  </td>
                  <td className="p-3">{t.client_name} <span className="text-slate-400">({t.client_code})</span></td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(t.priority === 'Urgent' ? 'High' : t.priority)}`}>
                      {t.priority}
                    </span>
                  </td>
                  <td className="p-3">{t.assigned_name || 'Unassigned'}</td>
                  <td className="p-3">{formatDate(t.resolved_date)}</td>
                  <td className="p-3">
                    <select
                      value={t.status}
                      onChange={(e) => updateStatus(t.id, e.target.value as TicketRecord['status'])}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                    >
                      {TICKET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openEdit(t)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"><Edit className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(t.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{editing ? `Edit Ticket (${editing.code})` : 'Create Support Ticket'}</h3>
              <button onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {error && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-600">{error}</div>}
            <form onSubmit={handleSave} className="space-y-3">
              {!editing && (
                <div>
                  <label className="block font-medium mb-1">Client *</label>
                  <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">-- Select Client --</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">Subject *</label>
                <input required value={form.subject || ''} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="e.g. SSL certificate renewal issue" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Priority</label>
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {TICKET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Assigned User</label>
                  <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value ? Number(e.target.value) : '' })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">-- Current User --</option>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Resolved Date</label>
                  <input type="date" value={form.resolved_date || ''} onChange={(e) => setForm({ ...form, resolved_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Description</label>
                <textarea rows={3} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                  {saving ? 'Saving...' : editing ? 'Save Ticket' : 'Create Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
