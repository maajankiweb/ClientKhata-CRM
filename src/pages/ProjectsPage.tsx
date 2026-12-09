import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Kanban, List, Plus, Edit, Search } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, PROJECT_STATUSES, statusColor } from '../lib/format';
import { parseCustomData, useMetadata } from '../context/MetadataContext';
import { MetadataCustomFields } from '../components/MetadataCustomFields';
import { BottomSheet, PullToRefresh } from '../components/MobileUI';
import type { Client, Project } from '../types';

export function ProjectsPage() {
  const { getFieldLabel, getCustomFields } = useMetadata();
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [view, setView] = useState<'kanban' | 'list' | 'calendar'>('kanban');
  const [search, setSearch] = useState('');
  const [customFilters, setCustomFilters] = useState<Record<string, string>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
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
  const [customValues, setCustomValues] = useState<Record<string, any>>({});

  const load = async () => {
    await Promise.all([
      api<{ projects: Project[] }>('/api/projects').then((r) => setProjects(r.projects)),
      api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)),
    ]).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const customFields = getCustomFields('projects');
  const listCustomFields = customFields.filter((f) => f.showInList);
  const filterCustomFields = customFields.filter((f) => f.filterable);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (search) {
        const q = search.toLowerCase();
        const hit =
          p.name.toLowerCase().includes(q) ||
          (p.code || '').toLowerCase().includes(q) ||
          (p.client_name || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      const cfData = parseCustomData(p.custom_data);
      for (const cf of filterCustomFields) {
        const fVal = customFilters[cf.name];
        if (!fVal) continue;
        const raw = cfData[cf.name];
        if (cf.type === 'checkbox') {
          if (fVal === 'true' && !raw) return false;
          if (fVal === 'false' && raw) return false;
        } else if (!String(raw ?? '').toLowerCase().includes(fVal.toLowerCase())) {
          return false;
        }
      }
      return true;
    });
  }, [projects, search, customFilters, filterCustomFields]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      client_id: clients[0]?.id || '',
      name: '',
      description: '',
      start_date: new Date().toISOString().slice(0, 10),
      deadline: '',
      budget: 0,
      progress: 0,
      status: 'Not Started',
      deliverables: '',
    });
    setCustomValues({});
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setForm({ ...p });
    setCustomValues(parseCustomData(p.custom_data));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await api(`/api/projects/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...form, custom_data: customValues }),
      });
    } else {
      await api('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ ...form, custom_data: customValues }),
      });
    }
    setModalOpen(false);
    setCustomValues({});
    load();
  };

  const updateStatus = async (id: number, status: string) => {
    await api(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  return (
    <PullToRefresh onRefresh={load}>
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
          <button onClick={openCreate} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
            <Plus className="w-4 h-4" /> New Project
          </button>
        </div>
      </div>

      {/* Filter bar (including Custom Fields) */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects or clients..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none"
          />
        </div>
        {filterCustomFields.map((cf) =>
          cf.type === 'select' ? (
            <select
              key={cf.name}
              value={customFilters[cf.name] || ''}
              onChange={(e) => setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value }))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">All {cf.label}</option>
              {(cf.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
            </select>
          ) : cf.type === 'checkbox' ? (
            <select
              key={cf.name}
              value={customFilters[cf.name] || ''}
              onChange={(e) => setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value }))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">{cf.label}: Any</option>
              <option value="true">{cf.label}: Yes</option>
              <option value="false">{cf.label}: No</option>
            </select>
          ) : (
            <input
              key={cf.name}
              value={customFilters[cf.name] || ''}
              onChange={(e) => setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value }))}
              placeholder={`Filter ${cf.label}...`}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 w-36"
            />
          )
        )}
      </div>

      {view === 'kanban' && (
        <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory touch-pan-x">
          {PROJECT_STATUSES.map((st) => {
            const colItems = filteredProjects.filter((p) => p.status === st);
            return (
              <div key={st} className="w-[84vw] sm:w-72 snap-center shrink-0 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold">{st}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-slate-800">{colItems.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colItems.map((p) => (
                    <div key={p.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold">{p.name}</div>
                        <button onClick={() => openEdit(p)} className="text-slate-400 hover:text-indigo-600 cursor-pointer" title="Edit project">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-slate-500">{p.client_name} • <span className="font-mono">{p.code}</span></div>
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
        <>
          <div className="md:hidden space-y-3">
            {filteredProjects.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
                No projects found.
              </div>
            ) : (
              filteredProjects.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                      <div className="text-slate-500">{p.client_name} • {p.code}</div>
                    </div>
                    <button onClick={() => openEdit(p)} className="touch-target px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer flex items-center gap-1">
                      <Edit className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600" style={{ width: `${p.progress}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>Budget: <strong>{formatINR(p.budget)}</strong></span>
                    <span>Due: {formatDate(p.deadline)}</span>
                  </div>
                  <select value={p.status} onChange={(e) => updateStatus(p.id, e.target.value)} className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border ${statusColor(p.status)}`}>
                    {PROJECT_STATUSES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
                <th className="p-3">{getFieldLabel('projects', 'name', 'Project')}</th>
                <th className="p-3">{getFieldLabel('projects', 'client_id', 'Client')}</th>
                <th className="p-3">{getFieldLabel('projects', 'budget', 'Budget')}</th>
                <th className="p-3">{getFieldLabel('projects', 'progress', 'Progress')}</th>
                <th className="p-3">{getFieldLabel('projects', 'deadline', 'Deadline')}</th>
                {listCustomFields.map((cf) => (
                  <th key={cf.name} className="p-3">{cf.label}</th>
                ))}
                <th className="p-3">{getFieldLabel('projects', 'status', 'Status')}</th>
                <th className="p-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProjects.length === 0 ? (
                <tr><td colSpan={7 + listCustomFields.length} className="p-8 text-center text-slate-400">No projects found.</td></tr>
              ) : (
                filteredProjects.map((p) => {
                  const cfData = parseCustomData(p.custom_data);
                  return (
                    <tr key={p.id}>
                      <td className="p-3 font-medium">{p.name} <span className="text-slate-400">({p.code})</span></td>
                      <td className="p-3">{p.client_name}</td>
                      <td className="p-3">{formatINR(p.budget)}</td>
                      <td className="p-3">{p.progress}%</td>
                      <td className="p-3">{formatDate(p.deadline)}</td>
                      {listCustomFields.map((cf) => {
                        const v = cfData[cf.name];
                        return <td key={cf.name} className="p-3">{cf.type === 'checkbox' ? (v ? 'Yes' : 'No') : v || '—'}</td>;
                      })}
                      <td className="p-3">
                        <select value={p.status} onChange={(e) => updateStatus(p.id, e.target.value)} className={`px-2 py-1 rounded-full text-[11px] font-semibold border ${statusColor(p.status)}`}>
                          {PROJECT_STATUSES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                        </select>
                      </td>
                      <td className="p-3 text-right">
                        <button onClick={() => openEdit(p)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </>
      )}

      {view === 'calendar' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((p) => (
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

      <BottomSheet
        open={modalOpen}
        fullScreenMobile
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Project (${editing.code})` : 'Create New Project'}
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="touch-target flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" form="project-modal-form" className="touch-target flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer">
              {editing ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        }
      >
        <form id="project-modal-form" onSubmit={handleSave} className="space-y-4 text-sm sm:text-xs">
          {!editing && (
            <div>
              <label className="block font-medium mb-1">{getFieldLabel('projects', 'client_id', 'Client')} *</label>
              <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="">-- Select Client --</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block font-medium mb-1">{getFieldLabel('projects', 'name', 'Project Name')} *</label>
            <input required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">{getFieldLabel('projects', 'budget', 'Budget (₹)')}</label>
              <input type="number" inputMode="numeric" value={form.budget ?? 0} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block font-medium mb-1">{getFieldLabel('projects', 'progress', 'Progress (%)')}</label>
              <input type="number" inputMode="numeric" min={0} max={100} value={form.progress ?? 0} onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block font-medium mb-1">{getFieldLabel('projects', 'deadline', 'Deadline')}</label>
              <input type="date" value={form.deadline || ''} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block font-medium mb-1">{getFieldLabel('projects', 'status', 'Status')}</label>
              <select value={form.status || 'Not Started'} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">{getFieldLabel('projects', 'deliverables', 'Deliverables')}</label>
            <textarea rows={2} value={form.deliverables || ''} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <MetadataCustomFields
            fields={customFields}
            values={customValues}
            onChange={(k, v) => setCustomValues((prev) => ({ ...prev, [k]: v }))}
          />
        </form>
      </BottomSheet>
    </div>
    </PullToRefresh>
  );
}
