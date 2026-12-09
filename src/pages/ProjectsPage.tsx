import React, { useEffect, useState } from 'react';
import { Calendar, Kanban, List, Plus, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, PROJECT_STATUSES, statusColor } from '../lib/format';
import type { Client, Project } from '../types';

export function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [view, setView] = useState<'kanban' | 'list' | 'calendar'>('kanban');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>({
    client_id: '',
    name: '',
    description: '',
    start_date: new Date().toISOString().slice(0, 10),
    deadline: '',
    budget: 0,
    progress: 0,
    status: 'Not Started',
    deliverables: '',
  });

  const load = () => {
    api<{ projects: Project[] }>('/api/projects').then((r) => setProjects(r.projects)).catch(() => {});
    api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/projects', { method: 'POST', body: JSON.stringify(form) });
    setModalOpen(false);
    setForm({ ...form, name: '', description: '', deliverables: '' });
    load();
  };

  const updateStatus = async (id: number, status: string) => {
    await api(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Project Management</h1>
          <p className="text-sm text-slate-500">Kanban Board, List View, and Calendar View.</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs">
            <button onClick={() => setView('kanban')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${view === 'kanban' ? 'bg-indigo-600 text-white' : ''}`}>
              <Kanban className="w-3.5 h-3.5" /> Kanban
            </button>
            <button onClick={() => setView('list')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${view === 'list' ? 'bg-indigo-600 text-white' : ''}`}>
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button onClick={() => setView('calendar')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${view === 'calendar' ? 'bg-indigo-600 text-white' : ''}`}>
              <Calendar className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>
          <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
            <Plus className="w-4 h-4" /> New Project
          </button>
        </div>
      </div>

      {view === 'kanban' && (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {PROJECT_STATUSES.map((st) => {
            const colItems = projects.filter((p) => p.status === st);
            return (
              <div key={st} className="w-72 shrink-0 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold">{st}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-slate-800">{colItems.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colItems.map((p) => (
                    <div key={p.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold">{p.name}</div>
                        <span className="text-[10px] font-mono text-slate-400">{p.code}</span>
                      </div>
                      <div className="text-slate-500">{p.client_name}</div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600" style={{ width: `${p.progress}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>{formatINR(p.budget)}</span>
                        <span>{p.progress}%</span>
                      </div>
                      <select value={p.status} onChange={(e) => updateStatus(p.id, e.target.value)} className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]">
                        {PROJECT_STATUSES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'list' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
                <th className="p-3">Project</th>
                <th className="p-3">Client</th>
                <th className="p-3">Budget</th>
                <th className="p-3">Progress</th>
                <th className="p-3">Deadline</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {projects.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-medium">{p.name} <span className="text-slate-400">({p.code})</span></td>
                  <td className="p-3">{p.client_name}</td>
                  <td className="p-3">{formatINR(p.budget)}</td>
                  <td className="p-3">{p.progress}%</td>
                  <td className="p-3">{formatDate(p.deadline)}</td>
                  <td className="p-3">
                    <select value={p.status} onChange={(e) => updateStatus(p.id, e.target.value)} className={`px-2 py-1 rounded-full text-[11px] font-semibold border ${statusColor(p.status)}`}>
                      {PROJECT_STATUSES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === 'calendar' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => (
            <div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="font-semibold text-sm">{p.name}</span>
                <span className={`px-2 py-0.5 text-[10px] rounded-full border ${statusColor(p.status)}`}>{p.status}</span>
              </div>
              <div className="text-slate-500">Client: {p.client_name}</div>
              <div>Start: {formatDate(p.start_date)} • Deadline: {formatDate(p.deadline)}</div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-base">Create New Project</h3>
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
              <div>
                <label className="block font-medium mb-1">Project Name *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Budget (₹)</label>
                  <input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Deadline</label>
                  <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Deliverables</label>
                <textarea rows={2} value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Create Project</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
