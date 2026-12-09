import React, { useEffect, useState } from 'react';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import type { Client, DocumentItem } from '../types';

export function DocumentsPage() {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [kind, setKind] = useState('Other');
  const [clientId, setClientId] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const load = () => {
    api<{ documents: DocumentItem[] }>('/api/documents').then((r) => setDocs(r.documents)).catch(() => {});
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
    fd.append('kind', kind);
    if (clientId) fd.append('client_id', clientId);
    await api('/api/documents', { method: 'POST', body: fd });
    setFile(null);
    load();
  };

  const handleDelete = async (id: number) => {
    await api(`/api/documents/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Documents & File Management</h1>
        <p className="text-sm text-slate-500">Files stored locally in <code className="font-mono text-xs">data/files/</code>.</p>
      </div>

      <form onSubmit={handleUpload} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3 text-xs">
        <div>
          <label className="block font-medium mb-1">Kind</label>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <option>Proposal</option>
            <option>Agreement</option>
            <option>Invoice</option>
            <option>Report</option>
            <option>Deliverable</option>
            <option>Image</option>
            <option>Other</option>
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Client</label>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <option value="">-- General --</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
          </select>
        </div>
        <div>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
        </div>
        <button type="submit" disabled={!file} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
          <Upload className="w-3.5 h-3.5" /> Upload
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {docs.length === 0 ? (
          <div className="col-span-full p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
            No documents uploaded yet.
          </div>
        ) : (
          docs.map((d) => (
            <div key={d.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="font-semibold text-sm truncate">{d.filename}</span>
              </div>
              <div className="text-slate-500">{d.kind} • {d.client_name || 'Company'} • {formatDate(d.uploaded_at)}</div>
              <div className="flex items-center justify-between pt-2">
                <a href={`/${d.stored_path}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-indigo-600 hover:underline">
                  <Download className="w-3.5 h-3.5" /> Open / Download
                </a>
                <button onClick={() => handleDelete(d.id)} className="text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
