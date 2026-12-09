import React, { useEffect, useState } from 'react';
import { FileBarChart2, Upload, Eye, Download } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import type { Client, DocumentItem, Project } from '../types';

export function ReportsPortfolioPage() {
  const [reports, setReports] = useState<DocumentItem[]>([]);
  const [completedProjects, setCompletedProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [clientId, setClientId] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const load = () => {
    api<{ documents: DocumentItem[] }>('/api/documents?kind=Report').then((r) => setReports(r.documents)).catch(() => {});
    api<{ projects: Project[] }>('/api/projects?completedOnly=1').then((r) => setCompletedProjects(r.projects)).catch(() => {});
    api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', 'Report');
    if (clientId) fd.append('client_id', clientId);
    await api('/api/documents', { method: 'POST', body: fd });
    setFile(null);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Reports & Client Portfolio</h1>
        <p className="text-sm text-slate-500">Upload, preview, and download final project reports and deliverables.</p>
      </div>

      <form onSubmit={handleUpload} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3 text-xs">
        <div className="w-56">
          <label className="block font-medium mb-1">Client</label>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <option value="">-- Select Client --</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Report File (PDF / Image)</label>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
        </div>
        <button type="submit" disabled={!file} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
          <Upload className="w-3.5 h-3.5" /> Upload Report
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((r) => (
          <div key={r.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <FileBarChart2 className="w-4 h-4 text-indigo-500" />
              <span className="font-semibold text-sm truncate">{r.filename}</span>
            </div>
            <div className="text-slate-500">Client: {r.client_name || 'General'} • {formatDate(r.uploaded_at)}</div>
            <div className="flex items-center gap-2 pt-2">
              <button onClick={() => setPreviewDoc(r)} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <Eye className="w-3.5 h-3.5" /> Preview
              </button>
              <a href={`/${r.stored_path}`} download={r.filename} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50">
                <Download className="w-3.5 h-3.5" /> Download
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-semibold mb-3">Delivered Portfolio History</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {completedProjects.map((p) => (
            <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-sm">{p.name}</div>
                <div className="text-slate-500">{p.client_name} • {p.deliverables || '—'}</div>
              </div>
              <div className="text-slate-400">Delivered {formatDate(p.completed_date)}</div>
            </div>
          ))}
        </div>
      </div>

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="w-full max-w-4xl h-[85vh] bg-white dark:bg-slate-900 rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <span className="font-semibold text-sm">{previewDoc.filename}</span>
              <button onClick={() => setPreviewDoc(null)} className="text-xs px-3 py-1 rounded bg-slate-100 dark:bg-slate-800">Close</button>
            </div>
            <iframe src={`/${previewDoc.stored_path}`} className="flex-1 w-full" title={previewDoc.filename} />
          </div>
        </div>
      )}
    </div>
  );
}
