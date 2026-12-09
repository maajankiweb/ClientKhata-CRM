import React, { useEffect, useState } from 'react';
import { Bell, Database, Download, Plus, Trash2, Upload, UserCog, Sliders } from 'lucide-react';
import { api, getToken } from '../lib/api';
import { formatDate, formatINR } from '../lib/format';
import { BarChart, DonutChart } from '../components/Charts';
import { SavedReportsBuilder } from '../components/SavedReportsBuilder';
import { useMetadata } from '../context/MetadataContext';
import type { MetadataFieldType, StatusItem, User } from '../types';

export function TeamPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'member' });
  const [error, setError] = useState('');

  const load = () => {
    api<{ users: User[] }>('/api/auth/users').then((r) => setUsers(r.users)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api('/api/auth/users', { method: 'POST', body: JSON.stringify(form) });
      setForm({ name: '', email: '', password: '', role: 'member' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Team & Role Management</h1>
        <p className="text-sm text-slate-500">Roles: <code className="font-mono text-xs">super_admin</code>, <code className="font-mono text-xs">admin</code>, <code className="font-mono text-xs">manager</code>, <code className="font-mono text-xs">member</code>, <code className="font-mono text-xs">viewer</code>.</p>
      </div>

      <form onSubmit={handleAdd} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
        <div className="font-semibold flex items-center gap-2"><UserCog className="w-4 h-4 text-indigo-500" /> Add Team Member</div>
        {error && <div className="text-rose-600">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <input required type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <option value="super_admin">super_admin</option>
            <option value="admin">admin</option>
            <option value="manager">manager</option>
            <option value="member">member</option>
            <option value="viewer">viewer</option>
          </select>
        </div>
        <button type="submit" className="flex items-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Create Account
        </button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {users.map((u) => (
          <div key={u.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold">
              {u.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-sm truncate">{u.name}</div>
              <div className="text-xs text-slate-500 truncate">{u.email}</div>
              <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50">
                {u.role}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    api('/api/dashboard/overview').then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Analytics & Business Reports</h1>
        <p className="text-sm text-slate-500">Revenue performance, client growth, and status distribution.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-2">Monthly Revenue</h2>
          <BarChart data={data?.charts?.monthlyRevenueSeries || []} valueKey="revenue" labelKey="month" color="#10b981" formatValue={(v) => formatINR(v)} />
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-2">Client Growth</h2>
          <BarChart data={data?.charts?.clientGrowthSeries || []} valueKey="count" labelKey="month" color="#6366f1" />
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-2">Client Statuses Distribution</h2>
          <DonutChart data={data?.charts?.clientCategoryDist || []} />
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-2">Project Status Distribution</h2>
          <DonutChart data={data?.charts?.projectStatusDist || []} />
        </div>
      </div>

      <SavedReportsBuilder />
    </div>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const load = () => {
    api<{ notifications: any[] }>('/api/notifications').then((r) => setItems(r.notifications)).catch(() => {});
  };
  useEffect(() => {
    load();
  }, []);

  const markRead = async (rawId: number) => {
    await api(`/api/notifications/mark-read/${rawId}`, { method: 'POST' });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notifications & Reminders</h1>
        <p className="text-sm text-slate-500">Live alerts from overdue follow-ups, pending dues, and workflow automation rules.</p>
      </div>

      <div className="space-y-2.5">
        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
            All caught up! No overdue follow-ups or pending dues.
          </div>
        ) : (
          items.map((n) => (
            <div key={n.id} className="p-4 rounded-2xl border bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-indigo-500 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold">{n.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{n.message}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{n.type} • {formatDate(n.created_at)}</div>
                </div>
              </div>
              {n.rawId && (
                <button
                  onClick={() => markRead(n.rawId)}
                  className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700 text-[11px] font-medium hover:bg-white dark:hover:bg-slate-900 cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { entities, refreshMetadata } = useMetadata();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [newStatus, setNewStatus] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState('');
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreResult, setRestoreResult] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [smtpTestMsg, setSmtpTestMsg] = useState('');

  // Metadata / Custom fields editor
  const [selectedEntity, setSelectedEntity] = useState('clients');
  const [labelEdits, setLabelEdits] = useState<Record<string, string>>({});
  const [metaMsg, setMetaMsg] = useState('');
  const [newField, setNewField] = useState<{
    label: string;
    type: MetadataFieldType;
    options: string;
    required: boolean;
    showInList: boolean;
  }>({
    label: '',
    type: 'text',
    options: '',
    required: false,
    showInList: true,
  });

  const load = () => {
    api<{ settings: Record<string, string>; statuses: StatusItem[] }>('/api/settings')
      .then((r) => {
        setSettings(r.settings);
        setStatuses(r.statuses);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const schema = entities[selectedEntity];
    if (!schema) return;
    const map: Record<string, string> = {};
    for (const f of schema.fields) map[f.name] = f.label;
    setLabelEdits(map);
  }, [selectedEntity, entities]);

  const saveLabels = async (e: React.FormEvent) => {
    e.preventDefault();
    setMetaMsg('');
    await api(`/api/metadata/${selectedEntity}/labels`, {
      method: 'PUT',
      body: JSON.stringify({ labelOverrides: labelEdits }),
    });
    await refreshMetadata();
    setMetaMsg('Field labels updated.');
    setTimeout(() => setMetaMsg(''), 3000);
  };

  const addCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    setMetaMsg('');
    if (!newField.label.trim()) return;
    try {
      await api(`/api/metadata/${selectedEntity}/custom-fields`, {
        method: 'POST',
        body: JSON.stringify(newField),
      });
      setNewField({ label: '', type: 'text', options: '', required: false, showInList: true });
      await refreshMetadata();
      setMetaMsg('Custom field added.');
      setTimeout(() => setMetaMsg(''), 3000);
    } catch (err: any) {
      setMetaMsg(err.message || 'Failed to add custom field');
    }
  };

  const removeCustomField = async (fieldName: string) => {
    if (!confirm(`Remove custom field "${fieldName}"?`)) return;
    await api(`/api/metadata/${selectedEntity}/custom-fields/${fieldName}`, { method: 'DELETE' });
    await refreshMetadata();
    setMetaMsg('Custom field removed.');
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
    setSavedMsg('Settings saved.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const testSmtp = async () => {
    setSmtpTestMsg('Testing...');
    try {
      await api('/api/settings', { method: 'PUT', body: JSON.stringify({ settings }) });
      const res = await api<{ message: string }>('/api/email/test-smtp', { method: 'POST' });
      setSmtpTestMsg(res.message);
    } catch (err: any) {
      setSmtpTestMsg(err.message || 'SMTP test failed');
    }
  };

  const addStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStatus.trim()) return;
    await api('/api/settings/statuses', { method: 'POST', body: JSON.stringify({ name: newStatus }) });
    setNewStatus('');
    load();
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    const fd = new FormData();
    fd.append('file', importFile);
    const res = await api<{ imported: number; skipped: number; failed?: number }>('/api/data/import', { method: 'POST', body: fd });
    setImportResult(`Imported ${res.imported} records, skipped ${res.skipped} (duplicates/blank), failed ${res.failed || 0}.`);
    setImportFile(null);
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreFile) return;
    const fd = new FormData();
    fd.append('file', restoreFile);
    const res = await api<{ message: string }>('/api/settings/restore', { method: 'POST', body: fd });
    setRestoreResult(res.message || 'Database restored.');
    setRestoreFile(null);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings, Backup & Data</h1>
        <p className="text-sm text-slate-500">Manage agency settings, custom client statuses, spreadsheet import/export, and SQLite backup/restore.</p>
      </div>

      <form onSubmit={saveSettings} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Agency Settings</h2>
          {savedMsg && <span className="text-emerald-600 font-medium">{savedMsg}</span>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium mb-1">Company Name</label>
            <input value={settings.company_name || ''} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">Currency</label>
            <input value={settings.currency || 'INR'} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">Default Country Code</label>
            <input value={settings.country_code || '91'} onChange={(e) => setSettings({ ...settings, country_code: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">Save Settings</button>
      </form>

      {/* SMTP Email Settings */}
      <form onSubmit={saveSettings} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">SMTP Email Settings (Single Email Sending)</h2>
            <p className="text-slate-500 mt-0.5">Provide your own SMTP server credentials to send single client emails directly from ClientKhata.</p>
          </div>
          {smtpTestMsg && <span className="font-medium text-indigo-600">{smtpTestMsg}</span>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium mb-1">SMTP Host</label>
            <input placeholder="smtp.gmail.com" value={settings.smtp_host || ''} onChange={(e) => setSettings({ ...settings, smtp_host: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">SMTP Port</label>
            <input placeholder="587" value={settings.smtp_port || '587'} onChange={(e) => setSettings({ ...settings, smtp_port: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">Encryption / TLS</label>
            <select value={settings.smtp_secure || 'false'} onChange={(e) => setSettings({ ...settings, smtp_secure: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="false">STARTTLS (Port 587)</option>
              <option value="true">SSL/TLS (Port 465)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">SMTP Username</label>
            <input placeholder="you@domain.com" value={settings.smtp_user || ''} onChange={(e) => setSettings({ ...settings, smtp_user: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">SMTP Password / App Password</label>
            <input type="password" placeholder="••••••••" value={settings.smtp_pass || ''} onChange={(e) => setSettings({ ...settings, smtp_pass: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">From Name & Email</label>
            <div className="flex gap-2">
              <input placeholder="Agency Name" value={settings.smtp_from_name || ''} onChange={(e) => setSettings({ ...settings, smtp_from_name: e.target.value })} className="w-1/2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <input placeholder="hello@domain.com" value={settings.smtp_from_email || ''} onChange={(e) => setSettings({ ...settings, smtp_from_email: e.target.value })} className="w-1/2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">Save SMTP Settings</button>
          <button type="button" onClick={testSmtp} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium cursor-pointer">Test SMTP Connection</button>
        </div>
      </form>

      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
        <h2 className="text-sm font-semibold">Custom Lead / Client Statuses</h2>
        <div className="flex flex-wrap gap-2">
          {statuses.map((s) => (
            <span key={s.id} className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-medium">{s.name}</span>
          ))}
        </div>
        <form onSubmit={addStatus} className="flex gap-2 pt-2">
          <input placeholder="Add custom status..." value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Add Status</button>
        </form>
      </div>

      {/* JSON Metadata Schema & Custom Fields */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-500" /> Entity Metadata Schema, Labels & Custom Fields
            </h2>
            <p className="text-slate-500 mt-0.5">
              Driven by <code className="font-mono">metadata/entities.json</code> + local SQLite overrides. Rename labels or add custom fields without code changes.
            </p>
          </div>
          {metaMsg && <span className="text-emerald-600 font-semibold">{metaMsg}</span>}
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.values(entities).map((ent) => (
            <button
              key={ent.entity}
              type="button"
              onClick={() => setSelectedEntity(ent.entity)}
              className={`px-3 py-1.5 rounded-lg font-medium border cursor-pointer ${
                selectedEntity === ent.entity
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              {ent.pluralLabel}
            </button>
          ))}
        </div>

        {entities[selectedEntity] && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
            <form onSubmit={saveLabels} className="space-y-3">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                Rename Field Labels ({entities[selectedEntity].pluralLabel})
              </div>
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {entities[selectedEntity].fields.map((f) => (
                  <div key={f.name} className="flex items-center gap-2">
                    <span className="w-36 font-mono text-[11px] text-slate-400 truncate">{f.name}</span>
                    <input
                      value={labelEdits[f.name] ?? f.label}
                      onChange={(e) => setLabelEdits((prev) => ({ ...prev, [f.name]: e.target.value }))}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {f.type}
                    </span>
                    {f.isCustom && (
                      <button
                        type="button"
                        onClick={() => removeCustomField(f.name)}
                        title="Delete custom field"
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">
                Save Label Overrides
              </button>
            </form>

            <form onSubmit={addCustomField} className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                Add Custom Field to {entities[selectedEntity].pluralLabel}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Field Label *</label>
                  <input
                    required
                    placeholder="e.g. GSTIN, Referral Partner"
                    value={newField.label}
                    onChange={(e) => setNewField({ ...newField, label: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Field Type</label>
                  <select
                    value={newField.type}
                    onChange={(e) => setNewField({ ...newField, type: e.target.value as MetadataFieldType })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                    <option value="select">Dropdown</option>
                    <option value="checkbox">Checkbox</option>
                    <option value="textarea">Long Text</option>
                  </select>
                </div>
              </div>
              {newField.type === 'select' && (
                <div>
                  <label className="block font-medium mb-1">Dropdown Options (comma-separated) *</label>
                  <input
                    required
                    placeholder="Option A, Option B, Option C"
                    value={newField.options}
                    onChange={(e) => setNewField({ ...newField, options: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newField.required}
                    onChange={(e) => setNewField({ ...newField, required: e.target.checked })}
                  />
                  Required
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newField.showInList}
                    onChange={(e) => setNewField({ ...newField, showInList: e.target.checked })}
                  />
                  Show in List & Filters
                </label>
              </div>
              <button type="submit" className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Add Custom Field
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form onSubmit={handleImport} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Import Excel / CSV Spreadsheet</h2>
          <p className="text-slate-500">Supports PROJECT, Client Name, Project Budget, Payment Received, Payment Due, Client Address.</p>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => setImportFile(e.target.files?.[0] || null)} />
          {importResult && <div className="text-emerald-600 font-medium">{importResult}</div>}
          <div>
            <button type="submit" disabled={!importFile} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
              <Upload className="w-3.5 h-3.5" /> Import Spreadsheet
            </button>
          </div>
        </form>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-semibold">Backup Now & Restore Database</h2>
            <p className="text-slate-500 mt-1">All data lives locally in <code className="font-mono">data/crm.db</code>.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`/api/settings/backup?token=${getToken()}`} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold">
              <Database className="w-3.5 h-3.5" /> Backup Now (.db)
            </a>
            <a href={`/api/data/export/clients?format=xlsx&token=${getToken()}`} className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium">
              <Download className="w-3.5 h-3.5" /> Export Excel
            </a>
            <a href={`/api/data/export/clients?format=csv&token=${getToken()}`} className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
          </div>
          <form onSubmit={handleRestore} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-medium">Restore from Backup (.db)</div>
            <input type="file" accept=".db,.sqlite" onChange={(e) => setRestoreFile(e.target.files?.[0] || null)} />
            {restoreResult && <div className="text-emerald-600 font-medium">{restoreResult}</div>}
            <div>
              <button type="submit" disabled={!restoreFile} className="px-4 py-2 rounded-xl bg-amber-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                Restore Database
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
