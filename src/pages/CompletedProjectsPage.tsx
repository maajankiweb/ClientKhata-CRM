import React, { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, MessageCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR } from '../lib/format';
import type { Project } from '../types';

export function CompletedProjectsPage({ onOpenWhatsApp }: { onOpenWhatsApp: (target: any) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);

  const load = () => {
    api<{ projects: Project[] }>('/api/projects?completedOnly=1').then((r) => setProjects(r.projects)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const reopenProject = async (id: number) => {
    await api(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'In Progress' }) });
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Completed Projects Archive</h1>
        <p className="text-sm text-slate-500">Permanent record of delivered projects. Reopening a project restores it to In Progress.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.length === 0 ? (
          <div className="col-span-full p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
            No completed projects yet.
          </div>
        ) : (
          projects.map((p) => (
            <div key={p.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span className="font-semibold text-base">{p.name}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{p.client_name} ({p.client_code}) • {p.code}</div>
                </div>
                <span className="text-sm font-bold text-emerald-600">{formatINR(p.budget)}</span>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div><strong>Completed:</strong> {formatDate(p.completed_date)}</div>
                <div><strong>Deliverables:</strong> {p.deliverables || '—'}</div>
                <div><strong>Client Feedback:</strong> {p.client_feedback || '—'}</div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                {(p.whatsapp || p.phone) && (
                  <button
                    onClick={() => onOpenWhatsApp({ id: p.client_id, name: p.client_name, business_name: p.business_name, whatsapp: p.whatsapp || p.phone })}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 text-xs font-medium cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Reconnect
                  </button>
                )}
                <button onClick={() => reopenProject(p.id)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" /> Reopen Project
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
