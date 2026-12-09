import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Search, Trash2, Edit, X, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, statusColor } from '../lib/format';
import { parseCustomData, useMetadata } from '../context/MetadataContext';
import { MetadataCustomFields } from '../components/MetadataCustomFields';
import type { Client, Project, TaskItem, User } from '../types';

const TASK_STATUSES: TaskItem['status'][] = ['Todo', 'In Progress', 'Blocked', 'Done'];
const TASK_PRIORITIES: TaskItem['priority'][] = ['High', 'Medium', 'Low'];

export function TasksPage() {
  const { getFieldLabel, getCustomFields } = useMetadata();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState<'all' | 'mine' | 'overdue'>('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [form, setForm] = useState<any>({});
  const [customValues, setCustomValues] = useState<Record<string, any>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadTasks = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (scope === 'mine') params.set('mine', '1');
    if (scope === 'overdue') params.set('overdue', '1');
    if (statusFilter) params.set('status', statusFilter);
    if (priorityFilter) params.set('priority', priorityFilter);
    if (search) params.set('search', search);
    api<{ tasks: TaskItem[] }>(`/api/tasks?${params.toString()}`)
      .then((r) => setTasks(r.tasks))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    Promise.all([
      api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)),
      api<{ projects: Project[] }>('/api/projects').then((r) => setProjects(r.projects)),
      api<{ users: User[] }>('/api/auth/users').then((r) => setUsers(r.users)),
    ]).catch(() => {});
  }, []);

  useEffect(() => {
    loadTasks();
  }, [scope, statusFilter, priorityFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      due_date: new Date().toISOString().slice(0, 10),
      priority: 'Medium',
      status: 'Todo',
      client_id: '',
      project_id: '',
      assigned_to: '',
    });
    setCustomValues({});
    setError('');
    setModalOpen(true);
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setForm({
      ...t,
      client_id: t.client_id || '',
      project_id: t.project_id || '',
      assigned_to: t.assigned_to || '',
    });
    setCustomValues(parseCustomData(t.custom_data));
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.title?.trim()) {
      setError(`${getFieldLabel('tasks', 'title', 'Task Title')} is required.`);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, custom_data: customValues };
      if (editing) {
        await api(`/api/tasks/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
      }
      setModalOpen(false);
      loadTasks();
    } catch (err: any) {
      setError(err.message || 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: number, status: TaskItem['status']) => {
    await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    loadTasks();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this task?')) return;
    await api(`/api/tasks/${id}`, { method: 'DELETE' });
    loadTasks();
  };

  const customFields = getCustomFields('tasks');
  const overdueCount = tasks.filter((t) => t.is_overdue === 1).length;
  const openCount = tasks.filter((t) => t.status !== 'Done').length;
  const doneCount = tasks.filter((t) => t.status === 'Done').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Tasks</h1>
          <p className="text-sm text-slate-500">
            Track team action items linked to clients and projects ({openCount} open • {overdueCount} overdue • {doneCount} done).
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Task
        </button>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 text-xs">
          {[
            { key: 'all', label: 'All Tasks' },
            { key: 'mine', label: 'My Tasks' },
            { key: 'overdue', label: 'Overdue' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setScope(tab.key as any)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                scope === tab.key ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks, clients, projects..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="">All Statuses</option>
          {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="">All Priorities</option>
          {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      {/* Task List */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
              <th className="p-3">Task</th>
              <th className="p-3">Linked To</th>
              <th className="p-3">Assigned</th>
              <th className="p-3">Due Date</th>
              <th className="p-3">Priority</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">Loading tasks...</td></tr>
            ) : tasks.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">No tasks found. Create one to get started.</td></tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateStatus(t.id, t.status === 'Done' ? 'Todo' : 'Done')}
                        title={t.status === 'Done' ? 'Reopen task' : 'Mark done'}
                        className={`cursor-pointer ${t.status === 'Done' ? 'text-emerald-600' : 'text-slate-300 hover:text-emerald-500'}`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <div>
                        <div className={`font-semibold ${t.status === 'Done' ? 'line-through text-slate-400' : ''}`}>
                          {t.title}
                        </div>
                        <div className="text-[11px] text-slate-400">{t.code} {t.description ? `• ${t.description}` : ''}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    <div>{t.client_name || '—'}</div>
                    {t.project_name && <div className="text-[11px] text-slate-400">{t.project_name}</div>}
                  </td>
                  <td className="p-3">{t.assigned_name || 'Unassigned'}</td>
                  <td className="p-3">
                    <div className={`inline-flex items-center gap-1 ${t.is_overdue ? 'text-rose-600 font-semibold' : ''}`}>
                      {t.is_overdue === 1 && <AlertTriangle className="w-3.5 h-3.5" />}
                      {formatDate(t.due_date)}
                    </div>
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(t.priority)}`}>
                      {t.priority}
                    </span>
                  </td>
                  <td className="p-3">
                    <select
                      value={t.status}
                      onChange={(e) => updateStatus(t.id, e.target.value as TaskItem['status'])}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                    >
                      {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openEdit(t)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer">
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(t.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold">{editing ? `Edit Task (${editing.code})` : 'Create Task'}</h3>
              <button onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-3 text-xs">
              {error && <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600">{error}</div>}
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('tasks', 'title', 'Task Title')} *</label>
                <input
                  required
                  value={form.title || ''}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Send updated proposal deck"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('tasks', 'due_date', 'Due Date')}</label>
                  <input
                    type="date"
                    value={form.due_date || ''}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('tasks', 'priority', 'Priority')}</label>
                  <select
                    value={form.priority || 'Medium'}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('tasks', 'status', 'Status')}</label>
                  <select
                    value={form.status || 'Todo'}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('tasks', 'assigned_to', 'Assigned User')}</label>
                  <select
                    value={form.assigned_to || ''}
                    onChange={(e) => setForm({ ...form, assigned_to: e.target.value ? Number(e.target.value) : '' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">-- Current User --</option>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('tasks', 'client_id', 'Linked Client')}</label>
                  <select
                    value={form.client_id || ''}
                    onChange={(e) => setForm({ ...form, client_id: e.target.value ? Number(e.target.value) : '' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">-- None --</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('tasks', 'project_id', 'Linked Project')}</label>
                  <select
                    value={form.project_id || ''}
                    onChange={(e) => setForm({ ...form, project_id: e.target.value ? Number(e.target.value) : '' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">-- None --</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('tasks', 'description', 'Description')}</label>
                <textarea
                  rows={2}
                  value={form.description || ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <MetadataCustomFields
                fields={customFields}
                values={customValues}
                onChange={(k, v) => setCustomValues((prev) => ({ ...prev, [k]: v }))}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                  {saving ? 'Saving...' : editing ? 'Save Task' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
