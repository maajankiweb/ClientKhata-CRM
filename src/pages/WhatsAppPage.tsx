import React, { useEffect, useState } from 'react';
import { MessageCircle, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, statusColor } from '../lib/format';
import type { WhatsAppLog, WhatsAppTemplate } from '../types';

export function WhatsAppPage({ onOpenQuickSend }: { onOpenQuickSend: () => void }) {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [logs, setLogs] = useState<WhatsAppLog[]>([]);
  const [newTpl, setNewTpl] = useState({ name: '', category: 'New Lead', body: '' });

  const load = () => {
    api<{ templates: WhatsAppTemplate[] }>('/api/whatsapp/templates').then((r) => setTemplates(r.templates)).catch(() => {});
    api<{ logs: WhatsAppLog[] }>('/api/whatsapp/logs').then((r) => setLogs(r.logs)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTpl.name || !newTpl.body) return;
    await api('/api/whatsapp/templates', { method: 'POST', body: JSON.stringify(newTpl) });
    setNewTpl({ name: '', category: 'New Lead', body: '' });
    load();
  };

  const handleDeleteTemplate = async (id: number) => {
    await api(`/api/whatsapp/templates/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">WhatsApp Click-to-Chat Hub</h1>
          <p className="text-sm text-slate-500">Manage message templates and audit every WhatsApp link_opened log.</p>
        </div>
        <button onClick={onOpenQuickSend} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
          <MessageCircle className="w-4 h-4" /> Compose WhatsApp
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold">Message Templates</h2>
          <div className="space-y-2.5">
            {templates.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px]">{t.category}</span>
                    <button onClick={() => handleDeleteTemplate(t.id)} className="text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{t.body}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddTemplate} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold">Add Custom Template</div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Template Name" value={newTpl.name} onChange={(e) => setNewTpl({ ...newTpl, name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <select value={newTpl.category} onChange={(e) => setNewTpl({ ...newTpl, category: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option>New Lead</option>
                <option>Interested Client</option>
                <option>Existing Client</option>
                <option>Payment</option>
                <option>General</option>
              </select>
            </div>
            <textarea rows={2} placeholder="Use {{Client Name}}, {{Company Name}}, {{Service Name}}, {{Follow-up Date}}, {{Pending Amount}}" value={newTpl.body} onChange={(e) => setNewTpl({ ...newTpl, body: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <button type="submit" className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Save Template
            </button>
          </form>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold">Message Log</h2>
          <div className="space-y-2.5 max-h-[540px] overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No WhatsApp messages logged yet.</p>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{l.recipient_name} ({l.whatsapp || l.client_code})</span>
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(l.status)}`}>{l.status}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{l.body}</p>
                  <div className="text-[11px] text-slate-400">{l.template_name || 'Custom'} • {l.channel} • {formatDate(l.created_at)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
