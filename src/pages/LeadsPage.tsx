import React, { useEffect, useState } from 'react';
import { Plus, MessageCircle, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { formatINR, statusColor } from '../lib/format';
import type { Client, StatusItem } from '../types';

interface LeadsPageProps {
  onOpenProfile: (id: number) => void;
  onAddLead: () => void;
  onOpenWhatsApp: (client: Client) => void;
  refreshKey: number;
}

export function LeadsPage({ onOpenProfile, onAddLead, onOpenWhatsApp, refreshKey }: LeadsPageProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [activeStatusId, setActiveStatusId] = useState<number | 'All'>('All');

  const load = () => {
    api<{ clients: Client[] }>('/api/clients?archived=0').then((r) => setClients(r.clients)).catch(() => {});
    api<{ statuses: StatusItem[] }>('/api/clients/statuses').then((r) => setStatuses(r.statuses)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const moveStatus = async (clientId: number, statusId: number) => {
    await api(`/api/clients/${clientId}`, { method: 'PATCH', body: JSON.stringify({ status_id: statusId }) });
    load();
  };

  const filtered = activeStatusId === 'All' ? clients : clients.filter((c) => c.status_id === activeStatusId);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Leads & Client Statuses</h1>
          <p className="text-sm text-slate-500">Organize contacts across custom pipeline statuses.</p>
        </div>
        <button onClick={onAddLead} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
          <Plus className="w-4 h-4" /> Add New Lead
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveStatusId('All')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
            activeStatusId === 'All' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
          }`}
        >
          All ({clients.length})
        </button>
        {statuses.map((st) => {
          const count = clients.filter((c) => c.status_id === st.id).length;
          return (
            <button
              key={st.id}
              onClick={() => setActiveStatusId(st.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                activeStatusId === st.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              {st.name} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((c) => (
          <div key={c.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <button onClick={() => onOpenProfile(c.id)} className="text-left hover:text-indigo-600 cursor-pointer">
                  <div className="font-semibold text-sm">{c.name}</div>
                  <div className="text-xs text-slate-500">{c.business_name || c.city || c.code}</div>
                </button>
                <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(c.status_name)}`}>
                  {c.status_name}
                </span>
              </div>
              <div className="mt-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div>Service: {c.service_required || '—'}</div>
                <div>Source: {c.source} • Budget: {formatINR(c.total_budget)}</div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <select
                value={c.status_id}
                onChange={(e) => moveStatus(c.id, Number(e.target.value))}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                {statuses.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
              {(c.whatsapp || c.phone) && (
                <button onClick={() => onOpenWhatsApp(c)} title="WhatsApp" className="p-2 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/50 cursor-pointer">
                  <MessageCircle className="w-4 h-4" />
                </button>
              )}
              <button onClick={() => onOpenProfile(c.id)} title="Open Profile" className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
