import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { CLIENT_SOURCES, validatePhone } from '../lib/format';
import { parseCustomData, useMetadata } from '../context/MetadataContext';
import { useFeedback } from '../context/FeedbackContext';
import { MetadataCustomFields } from './MetadataCustomFields';
import { BottomSheet } from './MobileUI';
import type { Client, StatusItem, User } from '../types';

interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (client?: Client) => void;
  initialClient?: Client | null;
}

export function ClientFormModal({ open, onClose, onSaved, initialClient }: ClientFormModalProps) {
  const { getFieldLabel, getCustomFields } = useMetadata();
  const { toast } = useFeedback();
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState<any>({});
  const [customValues, setCustomValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ statuses: StatusItem[] }>('/api/clients/statuses')
      .then((r) => setStatuses(r.statuses))
      .catch(() => {});
    api<{ users: User[] }>('/api/auth/users')
      .then((r) => setUsers(r.users))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialClient) {
      setForm({ ...initialClient });
      setCustomValues(parseCustomData(initialClient.custom_data));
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
        assigned_to: '',
        next_followup_date: '',
        deal_value: 0,
        expected_close_date: '',
        probability: 20,
        lost_reason: '',
        notes: '',
      });
      setCustomValues({});
    }
    setError('');
  }, [initialClient, open]);

  if (!open) return null;

  const customFields = getCustomFields('clients');
  const selectedStatus = statuses.find((s) => s.id === Number(form.status_id));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name?.trim()) {
      setError(`${getFieldLabel('clients', 'name', 'Client Name')} is required.`);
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

    for (const cf of customFields) {
      if (cf.required) {
        const v = customValues[cf.name];
        if (v === undefined || v === null || String(v).trim() === '') {
          setError(`${cf.label} is required.`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const payload = { ...form, custom_data: customValues };
      if (initialClient?.id) {
        await api(`/api/clients/${initialClient.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast('Client updated');
        onSaved();
      } else {
        const res = await api<{ client: Client }>('/api/clients', { method: 'POST', body: JSON.stringify(payload) });
        toast('Client created');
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
    <BottomSheet
      open={open}
      fullScreenMobile
      onClose={onClose}
      title={initialClient ? `Edit Client (${initialClient.code})` : 'Add New Client / Lead'}
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="touch-target flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
            Cancel
          </button>
          <button type="submit" form="client-form-modal" disabled={saving} className="touch-target flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer disabled:opacity-50">
            {saving ? 'Saving...' : initialClient ? 'Save Changes' : 'Create Client'}
          </button>
        </div>
      }
    >
      <form id="client-form-modal" onSubmit={handleSubmit} className="space-y-4 text-sm sm:text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label={`${getFieldLabel('clients', 'name', 'Client Name')} *`} value={form.name || ''} onChange={(v) => set('name', v)} required />
          <Field label={getFieldLabel('clients', 'business_name', 'Business / Company Name')} value={form.business_name || ''} onChange={(v) => set('business_name', v)} />
          <Field label={getFieldLabel('clients', 'contact_person', 'Contact Person')} value={form.contact_person || ''} onChange={(v) => set('contact_person', v)} />
          <Field label={getFieldLabel('clients', 'phone', 'Phone Number')} type="tel" inputMode="tel" value={form.phone || ''} onChange={(v) => set('phone', v)} placeholder="919876543210" />
          <Field label={getFieldLabel('clients', 'whatsapp', 'WhatsApp Number')} type="tel" inputMode="tel" value={form.whatsapp || ''} onChange={(v) => set('whatsapp', v)} placeholder="919876543210" />
          <Field label={getFieldLabel('clients', 'email', 'Email')} type="email" inputMode="email" value={form.email || ''} onChange={(v) => set('email', v)} />
          <Field label={getFieldLabel('clients', 'city', 'City')} value={form.city || ''} onChange={(v) => set('city', v)} />
          <Field label={getFieldLabel('clients', 'address', 'Address')} value={form.address || ''} onChange={(v) => set('address', v)} />

          <div>
            <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
              {getFieldLabel('clients', 'status_id', 'Pipeline Stage')}
            </label>
            <select
              value={form.status_id || 1}
              onChange={(e) => set('status_id', Number(e.target.value))}
              className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-sm"
            >
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
              {getFieldLabel('clients', 'source', 'Lead Source')}
            </label>
            <select
              value={form.source || 'Website'}
              onChange={(e) => set('source', e.target.value)}
              className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-sm"
            >
              {CLIENT_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <Field label={getFieldLabel('clients', 'service_required', 'Service Required')} value={form.service_required || ''} onChange={(v) => set('service_required', v)} placeholder="Website, SEO, Ads..." />
          <Field label={getFieldLabel('clients', 'next_followup_date', 'Next Follow-up Date')} type="date" value={form.next_followup_date || ''} onChange={(v) => set('next_followup_date', v)} />
          <Field label={getFieldLabel('clients', 'deal_value', 'Deal Value (₹)')} type="number" inputMode="numeric" value={form.deal_value ?? 0} onChange={(v) => set('deal_value', Number(v || 0))} />
          <Field label={getFieldLabel('clients', 'probability', 'Win Probability (%)')} type="number" inputMode="numeric" value={form.probability ?? 20} onChange={(v) => set('probability', Math.min(100, Math.max(0, Number(v || 0))))} />
          <Field label={getFieldLabel('clients', 'expected_close_date', 'Expected Close Date')} type="date" value={form.expected_close_date || ''} onChange={(v) => set('expected_close_date', v)} />

          <div>
            <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
              {getFieldLabel('clients', 'assigned_to', 'Assigned Team Member')}
            </label>
            <select
              value={form.assigned_to || ''}
              onChange={(e) => set('assigned_to', e.target.value ? Number(e.target.value) : '')}
              className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-sm"
            >
              <option value="">-- Current User --</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>

          {(selectedStatus?.is_closed === 1 || form.lost_reason) && (
            <div className="sm:col-span-2">
              <Field label={getFieldLabel('clients', 'lost_reason', 'Lost Reason')} value={form.lost_reason || ''} onChange={(v) => set('lost_reason', v)} placeholder="Budget constraints, went with competitor..." />
            </div>
          )}
        </div>

        <div>
          <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">
            {getFieldLabel('clients', 'notes', 'Notes')}
          </label>
          <textarea
            rows={3}
            value={form.notes || ''}
            onChange={(e) => set('notes', e.target.value)}
            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-sm"
          />
        </div>

        <MetadataCustomFields
          fields={customFields}
          values={customValues}
          onChange={(name, val) => setCustomValues((prev) => ({ ...prev, [name]: val }))}
        />
      </form>
    </BottomSheet>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  placeholder = '',
  required = false,
}: {
  label: string;
  value: any;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block font-medium mb-1 text-slate-600 dark:text-slate-300">{label}</label>
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-sm outline-none focus:border-indigo-500"
      />
    </div>
  );
}
