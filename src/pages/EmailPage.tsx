import React, { useEffect, useState } from 'react';
import { Mail, Plus, Send, Trash2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import type { Client, EmailLogRecord, EmailTemplate } from '../types';
import type { NavKey } from '../components/Layout';

export function EmailPage({ onNavigate }: { onNavigate: (page: NavKey) => void }) {
  const [clients, setClients] = useState<Client[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [logs, setLogs] = useState<EmailLogRecord[]>([]);
  const [smtpStatus, setSmtpStatus] = useState<{ configured: boolean; host?: string; fromEmail?: string; fromName?: string }>({ configured: false });
  const [loading, setLoading] = useState(true);

  // Single email composer
  const [clientId, setClientId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // New template form
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState('General');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplError, setTplError] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([
      api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)),
      api<{ templates: EmailTemplate[] }>('/api/email/templates').then((r) => setTemplates(r.templates)),
      api<{ logs: EmailLogRecord[] }>('/api/email/logs').then((r) => setLogs(r.logs)),
      api<any>('/api/email/smtp-status').then(setSmtpStatus),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const fillVars = (text: string, c?: Client) => {
    const company = smtpStatus.fromName || 'Our Agency';
    return text
      .replace(/\{\{Client Name\}\}/g, c?.name || 'Client')
      .replace(/\{\{Company Name\}\}/g, company)
      .replace(/\{\{Service Name\}\}/g, c?.service_required || 'your project')
      .replace(/\{\{Pending Amount\}\}/g, formatINR(c?.total_due || 0));
  };

  const handleClientSelect = (cid: string) => {
    setClientId(cid);
    const c = clients.find((x) => x.id === Number(cid));
    if (c?.email) setToEmail(c.email);
    if (templateId) {
      const t = templates.find((x) => x.id === Number(templateId));
      if (t) {
        setSubject(fillVars(t.subject, c));
        setBody(fillVars(t.body, c));
      }
    }
  };

  const handleTemplateSelect = (tid: string) => {
    setTemplateId(tid);
    const t = templates.find((x) => x.id === Number(tid));
    const c = clients.find((x) => x.id === Number(clientId));
    if (t) {
      setSubject(fillVars(t.subject, c));
      setBody(fillVars(t.body, c));
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendMsg(null);
    if (!clientId || !toEmail.trim() || !subject.trim() || !body.trim()) {
      setSendMsg({ ok: false, text: 'Select a client and fill recipient email, subject, and body.' });
      return;
    }
    setSending(true);
    try {
      const res = await api<{ message: string }>('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({
          client_id: Number(clientId),
          template_id: templateId ? Number(templateId) : null,
          to_email: toEmail.trim(),
          subject: subject.trim(),
          body: body.trim(),
        }),
      });
      setSendMsg({ ok: true, text: res.message });
      load();
    } catch (err: any) {
      setSendMsg({ ok: false, text: err.message || 'Failed to send email' });
      load();
    } finally {
      setSending(false);
    }
  };

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTplError('');
    if (!tplName.trim() || !tplSubject.trim() || !tplBody.trim()) {
      setTplError('Name, subject, and body are required.');
      return;
    }
    try {
      await api('/api/email/templates', {
        method: 'POST',
        body: JSON.stringify({ name: tplName, category: tplCategory, subject: tplSubject, body: tplBody }),
      });
      setTplName('');
      setTplSubject('');
      setTplBody('');
      load();
    } catch (err: any) {
      setTplError(err.message || 'Failed to create template');
    }
  };

  const deleteTemplate = async (id: number) => {
    if (!confirm('Delete this email template?')) return;
    await api(`/api/email/templates/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Email Templates & Single Email</h1>
          <p className="text-sm text-slate-500">Send a single personalized email using your own SMTP settings and log it to the client timeline.</p>
        </div>
        <button
          onClick={() => onNavigate('settings')}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
        >
          Configure SMTP Settings
        </button>
      </div>

      {!smtpStatus.configured && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>SMTP is not configured yet. Enter your SMTP host, port, and credentials in Settings to send emails.</span>
          </div>
          <button onClick={() => onNavigate('settings')} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold shrink-0 cursor-pointer">
            Open Settings
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Single Email Composer */}
        <form onSubmit={handleSend} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Mail className="w-4 h-4 text-indigo-500" /> Send Single Email
            </h2>
            {smtpStatus.configured && (
              <span className="text-[11px] text-emerald-600">SMTP: {smtpStatus.fromEmail}</span>
            )}
          </div>

          {sendMsg && (
            <div className={`p-2.5 rounded-lg ${sendMsg.ok ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'}`}>
              {sendMsg.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Client *</label>
              <select required value={clientId} onChange={(e) => handleClientSelect(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="">-- Select Client --</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.email || 'no email'})</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Template (optional)</label>
              <select value={templateId} onChange={(e) => handleTemplateSelect(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <option value="">-- Blank / Custom --</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">Recipient Email (single recipient only) *</label>
            <input required type="email" value={toEmail} onChange={(e) => setToEmail(e.target.value)} placeholder="client@company.com" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">Subject *</label>
            <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1">Message Body *</label>
            <textarea required rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message..." className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <button type="submit" disabled={sending} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
            <Send className="w-3.5 h-3.5" /> {sending ? 'Sending...' : 'Send Email'}
          </button>
        </form>

        {/* Email Templates Manager */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <h2 className="text-sm font-semibold">Email Templates</h2>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {templates.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleTemplateSelect(String(t.id))}
                  className="text-left min-w-0 flex-1 cursor-pointer hover:text-indigo-600"
                >
                  <div className="font-semibold">{t.name} <span className="text-[10px] text-slate-400">• {t.category}</span></div>
                  <div className="text-[11px] text-slate-500 truncate">{t.subject}</div>
                </button>
                <button onClick={() => deleteTemplate(t.id)} className="text-rose-500 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>

          <form onSubmit={createTemplate} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="font-semibold">New Template</div>
            {tplError && <div className="text-rose-600">{tplError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Template Name *" value={tplName} onChange={(e) => setTplName(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              <input placeholder="Category" value={tplCategory} onChange={(e) => setTplCategory(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <input required placeholder="Email Subject *" value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <textarea required rows={3} placeholder="Body (supports {{Client Name}}, {{Company Name}}, {{Service Name}}, {{Pending Amount}})" value={tplBody} onChange={(e) => setTplBody(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <button type="submit" className="flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Save Template
            </button>
          </form>
        </div>
      </div>

      {/* Sent Email Log */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">Sent Email History</div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
              <th className="p-3">Client</th>
              <th className="p-3">Recipient</th>
              <th className="p-3">Subject</th>
              <th className="p-3">Status</th>
              <th className="p-3">Sent At</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={5} className="p-8 text-center text-slate-400">Loading email log...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center text-slate-400">No emails sent yet.</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3 font-medium">{l.client_name}</td>
                  <td className="p-3">{l.to_email}</td>
                  <td className="p-3">{l.subject}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(l.status)}`}>
                      {l.status}
                    </span>
                    {l.error_message && <div className="text-[10px] text-rose-500 mt-0.5">{l.error_message}</div>}
                  </td>
                  <td className="p-3">{formatDate(l.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
