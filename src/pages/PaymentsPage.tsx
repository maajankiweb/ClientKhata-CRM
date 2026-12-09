import React, { useEffect, useState } from 'react';
import { IndianRupee, MessageCircle, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import type { Payment, Project } from '../types';

export function PaymentsPage({ onOpenWhatsApp }: { onOpenWhatsApp: (target: any) => void }) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>({
    project_id: '',
    amount: '',
    kind: 'payment',
    method: 'UPI',
    paid_on: new Date().toISOString().slice(0, 10),
    note: '',
  });

  const load = () => {
    api<{ payments: Payment[]; projectBalances: any[] }>('/api/payments')
      .then((r) => {
        setPayments(r.payments);
        setBalances(r.projectBalances);
      })
      .catch(() => {});
    api<{ projects: Project[] }>('/api/projects').then((r) => setProjects(r.projects)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/payments', { method: 'POST', body: JSON.stringify(form) });
    setModalOpen(false);
    setForm({ ...form, amount: '', note: '' });
    load();
  };

  const handleDelete = async (id: number) => {
    await api(`/api/payments/${id}`, { method: 'DELETE' });
    load();
  };

  const totalReceived = balances.reduce((s, b) => s + Number(b.received || 0), 0);
  const totalPending = balances.reduce((s, b) => s + Math.max(0, Number(b.due || 0)), 0);
  const totalValue = balances.reduce((s, b) => s + Number(b.budget || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Payments & Revenue</h1>
          <p className="text-sm text-slate-500">Project-wise finances from <code className="font-mono text-xs">v_project_finance</code>.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
          <Plus className="w-4 h-4" /> Record Payment
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Total Project Budgets</div>
          <div className="text-2xl font-bold mt-1">{formatINR(totalValue)}</div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Total Received</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{formatINR(totalReceived)}</div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Total Pending Dues</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{formatINR(totalPending)}</div>
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">Project-wise Payment Status</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
                <th className="p-3">Project</th>
                <th className="p-3">Client</th>
                <th className="p-3">Budget</th>
                <th className="p-3">Received</th>
                <th className="p-3">Due</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Reminder</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {balances.map((b) => (
                <tr key={b.project_id}>
                  <td className="p-3 font-medium">{b.name} <span className="text-slate-400">({b.code})</span></td>
                  <td className="p-3">{b.client_name}</td>
                  <td className="p-3">{formatINR(b.budget)}</td>
                  <td className="p-3 text-emerald-600 font-medium">{formatINR(b.received)}</td>
                  <td className="p-3 text-rose-600 font-bold">{formatINR(Math.max(0, b.due))}</td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(b.payment_status)}`}>{b.payment_status}</span>
                  </td>
                  <td className="p-3 text-right">
                    {b.due > 0 && (b.whatsapp || b.phone) && (
                      <button
                        onClick={() =>
                          onOpenWhatsApp({
                            id: b.client_id,
                            name: b.client_name,
                            business_name: b.business_name,
                            whatsapp: b.whatsapp || b.phone,
                            pendingAmount: b.due,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 text-[11px] font-medium cursor-pointer"
                      >
                        <MessageCircle className="w-3 h-3" /> Remind
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm flex items-center gap-2">
          <IndianRupee className="w-4 h-4 text-indigo-500" /> Transaction History
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] uppercase text-slate-500">
                <th className="p-3">Project</th>
                <th className="p-3">Client</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Method & Kind</th>
                <th className="p-3">Paid On</th>
                <th className="p-3">Note</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-medium">{p.project_name}</td>
                  <td className="p-3">{p.client_name}</td>
                  <td className="p-3 font-semibold text-emerald-600">{formatINR(p.amount)}</td>
                  <td className="p-3">{p.method || '—'} • {p.kind}</td>
                  <td className="p-3">{p.paid_on ? formatDate(p.paid_on) : 'Date unknown'}</td>
                  <td className="p-3 text-slate-500">{p.note || '—'}</td>
                  <td className="p-3 text-right">
                    <button onClick={() => handleDelete(p.id)} className="text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-base">Record Payment</h3>
              <button onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Project *</label>
                <select required value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="">-- Select Project --</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.client_name} ({p.code})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Amount (₹) *</label>
                  <input type="number" required min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Paid On</label>
                  <input type="date" value={form.paid_on} onChange={(e) => setForm({ ...form, paid_on: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Method</label>
                  <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option>UPI</option>
                    <option>Bank Transfer</option>
                    <option>Cash</option>
                    <option>Cheque</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Kind</label>
                  <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="advance">advance</option>
                    <option value="payment">payment</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Note</label>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-slate-500">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer">Save Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
