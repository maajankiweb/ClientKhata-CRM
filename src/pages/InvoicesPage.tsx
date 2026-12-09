import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Plus, Download, MessageCircle, Copy, Check, Trash2, X } from 'lucide-react';
import { api, getToken } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import { useMetadata } from '../context/MetadataContext';
import type { Client, InvoiceLineItem, InvoiceRecord, Project, ServiceItem } from '../types';

const DOC_STATUSES: InvoiceRecord['status'][] = ['Draft', 'Sent', 'Accepted', 'Paid', 'Overdue'];

export function InvoicesPage({ onOpenWhatsApp }: { onOpenWhatsApp: (target: any) => void }) {
  const { getFieldLabel } = useMetadata();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [messageModal, setMessageModal] = useState<InvoiceRecord | null>(null);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState<any>({
    doc_type: 'Invoice',
    client_id: '',
    project_id: '',
    status: 'Draft',
    issue_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    discount: 0,
    notes: '',
  });
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { service_id: null, name: '', description: '', quantity: 1, unit_price: 0, tax_pct: 18 },
  ]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (typeFilter) params.set('doc_type', typeFilter);
    if (statusFilter) params.set('status', statusFilter);
    Promise.all([
      api<{ invoices: InvoiceRecord[] }>(`/api/invoices?${params.toString()}`).then((r) => setInvoices(r.invoices)),
      api<{ clients: Client[] }>('/api/clients').then((r) => setClients(r.clients)),
      api<{ projects: Project[] }>('/api/projects').then((r) => setProjects(r.projects)),
      api<{ services: ServiceItem[] }>('/api/services?activeOnly=1').then((r) => setServices(r.services)),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [typeFilter, statusFilter]);

  const openCreate = (docType: 'Quotation' | 'Invoice' = 'Invoice') => {
    setForm({
      doc_type: docType,
      client_id: clients[0]?.id || '',
      project_id: '',
      status: 'Draft',
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: '',
      discount: 0,
      notes: '',
    });
    setItems([{ service_id: null, name: '', description: '', quantity: 1, unit_price: 0, tax_pct: 18 }]);
    setError('');
    setModalOpen(true);
  };

  const pickService = (idx: number, serviceId: string) => {
    const svc = services.find((s) => s.id === Number(serviceId));
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx
          ? svc
            ? {
                service_id: svc.id,
                name: svc.name,
                description: svc.description || '',
                quantity: it.quantity || 1,
                unit_price: svc.default_price,
                tax_pct: svc.tax_pct,
              }
            : { ...it, service_id: null }
          : it
      )
    );
  };

  const subtotal = items.reduce((s, it) => s + Math.round(Number(it.quantity || 1) * Number(it.unit_price || 0)), 0);
  const taxTotal = items.reduce((s, it) => {
    const base = Math.round(Number(it.quantity || 1) * Number(it.unit_price || 0));
    return s + Math.round((base * Number(it.tax_pct || 0)) / 100);
  }, 0);
  const grandTotal = Math.max(0, subtotal + taxTotal - Number(form.discount || 0));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.client_id) {
      setError('Please select a client.');
      return;
    }
    const validItems = items.filter((it) => it.name.trim());
    if (validItems.length === 0) {
      setError('Add at least one service or line item with a name.');
      return;
    }

    setSaving(true);
    try {
      const res = await api<{ invoice: InvoiceRecord }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({ ...form, items: validItems }),
      });
      setModalOpen(false);
      load();
      setMessageModal(res.invoice);
    } catch (err: any) {
      setError(err.message || 'Failed to save document');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (inv: InvoiceRecord, status: InvoiceRecord['status']) => {
    await api(`/api/invoices/${inv.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this quotation/invoice?')) return;
    await api(`/api/invoices/${id}`, { method: 'DELETE' });
    load();
  };

  const copyMessage = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const clientProjects = projects.filter((p) => !form.client_id || p.client_id === Number(form.client_id));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Quotations & Invoices</h1>
          <p className="text-sm text-slate-500">Auto-numbered QT-001 / INV-001 documents with PDF export, WhatsApp/Email cover note, and payment linking.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openCreate('Quotation')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Quotation
          </button>
          <button
            onClick={() => openCreate('Invoice')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Invoice
          </button>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-3 text-xs">
        <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5">
          {[
            { k: '', l: 'All' },
            { k: 'Quotation', l: 'Quotations' },
            { k: 'Invoice', l: 'Invoices' },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setTypeFilter(t.k)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${typeFilter === t.k ? 'bg-indigo-600 text-white' : ''}`}
            >
              {t.l}
            </button>
          ))}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="">All Statuses</option>
          {DOC_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
              <th className="p-3">{getFieldLabel('invoices', 'number', 'Document No.')}</th>
              <th className="p-3">{getFieldLabel('invoices', 'client_id', 'Client')}</th>
              <th className="p-3">{getFieldLabel('invoices', 'issue_date', 'Issue Date')}</th>
              <th className="p-3">{getFieldLabel('invoices', 'due_date', 'Due Date')}</th>
              <th className="p-3">{getFieldLabel('invoices', 'total', 'Grand Total (₹)')}</th>
              <th className="p-3">{getFieldLabel('invoices', 'status', 'Status')}</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">Loading quotations & invoices...</td></tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-slate-400">
                  <FileSpreadsheet className="w-7 h-7 mx-auto mb-2 text-indigo-400" />
                  No quotations or invoices created yet.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-3">
                    <div className="font-semibold">{inv.number}</div>
                    <div className="text-[11px] text-slate-400">{inv.doc_type} {inv.payment_id ? '• Payment Linked' : ''}</div>
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{inv.client_name}</div>
                    <div className="text-[11px] text-slate-400">{inv.project_name || inv.business_name || '—'}</div>
                  </td>
                  <td className="p-3">{formatDate(inv.issue_date)}</td>
                  <td className="p-3">{formatDate(inv.due_date)}</td>
                  <td className="p-3 font-bold">{formatINR(inv.total)}</td>
                  <td className="p-3">
                    <select
                      value={inv.status}
                      onChange={(e) => updateStatus(inv, e.target.value as InvoiceRecord['status'])}
                      className={`px-2 py-1 rounded-full text-[11px] font-semibold border ${statusColor(inv.status)}`}
                    >
                      {DOC_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => setMessageModal(inv)}
                        title="Covering WhatsApp / Email Text"
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium cursor-pointer"
                      >
                        Message
                      </button>
                      <a
                        href={`/api/invoices/${inv.id}/pdf?token=${getToken()}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 text-[11px] font-medium"
                      >
                        <Download className="w-3 h-3" /> PDF
                      </a>
                      <button onClick={() => handleDelete(inv.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer">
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

      {/* Create Quotation / Invoice Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold">Create {form.doc_type}</h3>
              <button onClick={() => setModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {error && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-600">{error}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Type</label>
                  <select value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="Invoice">Invoice (INV-xxx)</option>
                    <option value="Quotation">Quotation (QT-xxx)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Client *</label>
                  <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value, project_id: '' })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">-- Select Client --</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Linked Project (optional)</label>
                  <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="">-- None --</option>
                    {clientProjects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Issue Date</label>
                  <input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Due Date</label>
                  <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {DOC_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Services & Line Items</span>
                  <button
                    type="button"
                    onClick={() => setItems([...items, { service_id: null, name: '', description: '', quantity: 1, unit_price: 0, tax_pct: 18 }])}
                    className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                  >
                    + Add Line Item
                  </button>
                </div>
                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 items-center">
                    <select
                      value={it.service_id || ''}
                      onChange={(e) => pickService(idx, e.target.value)}
                      className="col-span-12 sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Custom Item...</option>
                      {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({formatINR(s.default_price)})</option>)}
                    </select>
                    <input
                      required
                      placeholder="Item / Service name"
                      value={it.name}
                      onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                      className="col-span-12 sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      step="1"
                      placeholder="Qty"
                      value={it.quantity}
                      onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))}
                      className="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Price"
                      value={it.unit_price}
                      onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, unit_price: Number(e.target.value) } : x)))}
                      className="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Tax %"
                      value={it.tax_pct}
                      onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, tax_pct: Number(e.target.value) } : x)))}
                      className="col-span-3 sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-500 disabled:opacity-30 cursor-pointer flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block font-medium mb-1">Terms / Notes</label>
                  <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                  <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
                  <div className="flex justify-between"><span>Tax</span><span>{formatINR(taxTotal)}</span></div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Discount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.discount}
                      onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })}
                      className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-right"
                    />
                  </div>
                  <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-200 dark:border-slate-700">
                    <span>Grand Total</span><span>{formatINR(grandTotal)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                  {saving ? 'Generating...' : `Generate ${form.doc_type}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Covering WhatsApp / Email Message Modal */}
      {messageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Covering Message — {messageModal.number}</h3>
              <button onClick={() => setMessageModal(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <textarea
              readOnly
              rows={8}
              value={messageModal.message_text || ''}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex flex-wrap justify-between gap-2">
              <a
                href={`/api/invoices/${messageModal.id}/pdf?token=${getToken()}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </a>
              <div className="flex gap-2">
                <button
                  onClick={() => copyMessage(messageModal.message_text || '')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied!' : 'Copy Text'}
                </button>
                {(messageModal.whatsapp || messageModal.phone) && (
                  <button
                    onClick={() => {
                      const inv = messageModal;
                      setMessageModal(null);
                      onOpenWhatsApp({
                        id: inv.client_id,
                        name: inv.client_name,
                        business_name: inv.business_name,
                        whatsapp: inv.whatsapp || inv.phone,
                        pendingAmount: inv.total,
                      });
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Send via WhatsApp
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
