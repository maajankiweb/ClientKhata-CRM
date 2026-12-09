import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import { CLIENT_SOURCES, validatePhone } from '../lib/format';
import type { Client, StatusItem } from '../types';

interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (client?: Client) => void;
  initialClient?: Client | null;
}

export function ClientFormModal({ open, onClose, onSaved, initialClient }: ClientFormModalProps) {
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ statuses: StatusItem[] }>('/api/clients/statuses')
      .then((r) => setStatuses(r.statuses))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialClient) {
      setForm({ ...initialClient });
    } else {
      setForm({
        name: '',
        business_name: '',
        contact_person: '',
        phone: '',
        whatsapp: '',
        email: '',
        address: '',
        city: '',
        source: 'Website',
        service_required: '',
        status_id: 1,
        next_followup_date: '',
        notes: '',
      });
    }
    setError('');
  }, [initialClient, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name?.trim()) {
      setError('Client name is required.');
      return;
    }
    if (form.phone && !validatePhone(form.phone)) {
      setError('Phone must be 10–15 digits (include country code, e.g. 919876543210).');
      return;
    }
    if (form.whatsapp && !validatePhone(form.whatsapp)) {
      setError('WhatsApp must be 10–15 digits (include country code, e.g. 919876543210).');
      return;
    }

    setSaving(true);
    try {
      if (initialClient?.id) {
        await api(`/api/clients/${initialClient.id}`, { method: 'PATCH', body: JSON.stringify(form) });
        onSaved();
      } else {
        const res = await api<{ client: Client }>('/api/clients', { method: 'POST', body: JSON.stringify(form) });
        onSaved(res.client);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save client');
    } finally {
      setSaving(false);
    }
  };

  const set = (k: string, v: any) => setForm((prev: any) => ({ ...prev, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold">
            {initialClient ? `Edit Client (${initialClient.code})` : 'Add New Client / Lead'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Client Name *" value={form.name || ''} onChange={(v) => set('name', v)} required />
            <Field label="Business / Company Name" value={form.business_name || ''} onChange={(v) => set('business_name', v)} />
            <Field label="Contact Person" value={form.contact_person || ''} onChange={(v) => set('contact_person', v)} />
            <Field label="Phone (digits w/ country code)" value={form.phone || ''} onChange={(v) => set('phone', v)} placeholder="919876543210" />
            <Field label="WhatsApp (digits w/ country code)" value={form.whatsapp || ''} onChange={(v) => set('whatsapp', v)} placeholder="919876543210" />
            <Field label="Email" type="email" value={form.email || ''} onChange={(v) => set('email', v)} />
            <Field label="City" value={form.city || ''} onChange={(v) => set('city', v)} />
            <Field label="Address" value={form.address || ''} onChange={(v) => set('address', v)} />

            <div>
              <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">Status</label>
              <select
                value={form.status_id || 1}
                onChange={(e) => set('status_id', Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {statuses.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">Source</label>
              <select
                value={form.source || 'Website'}
                onChange={(e) => set('source', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {CLIENT_SOURCES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <Field label="Service Required" value={form.service_required || ''} onChange={(v) => set('service_required', v)} placeholder="Website, SEO, Ads..." />
            <Field label="Next Follow-up Date" type="date" value={form.next_followup_date || ''} onChange={(v) => set('next_followup_date', v)} />
          </div>

          <div>
            <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">Notes</label>
            <textarea
              rows={3}
              value={form.notes || ''}
              onChange={(e) => set('notes', e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-slate-500">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
              {saving ? 'Saving...' : initialClient ? 'Save Changes' : 'Create Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder = '',
  required = false,
}: {
  label: string;
  value: any;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">{label}</label>
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:border-indigo-500"
      />
    </div>
  );
}
