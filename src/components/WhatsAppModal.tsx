import React, { useEffect, useState } from 'react';
import { MessageCircle, ExternalLink, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatINR } from '../lib/format';
import type { WhatsAppTemplate } from '../types';

interface WhatsAppModalProps {
  open: boolean;
  onClose: () => void;
  clientId?: number | null;
  clientName: string;
  companyName?: string;
  serviceName?: string;
  followUpDate?: string;
  pendingAmount?: number;
  whatsappNumber: string;
  onSent?: () => void;
}

export function WhatsAppModal({
  open,
  onClose,
  clientId,
  clientName,
  companyName = '',
  serviceName = '',
  followUpDate = '',
  pendingAmount = 0,
  whatsappNumber,
  onSent,
}: WhatsAppModalProps) {
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [phone, setPhone] = useState(whatsappNumber || '');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPhone(whatsappNumber || '');
  }, [whatsappNumber, open]);

  useEffect(() => {
    if (!open) return;
    api<{ templates: WhatsAppTemplate[] }>('/api/whatsapp/templates')
      .then((res) => {
        setTemplates(res.templates);
        if (res.templates.length > 0 && !message) {
          applyTemplate(res.templates[0]);
        }
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const applyTemplate = (tpl: WhatsAppTemplate) => {
    setSelectedTemplateId(tpl.id);
    const rendered = tpl.body
      .replace(/\{\{Client Name\}\}/gi, clientName || 'there')
      .replace(/\{\{Company Name\}\}/gi, companyName || 'your company')
      .replace(/\{\{Service Name\}\}/gi, serviceName || 'our services')
      .replace(/\{\{Follow-up Date\}\}/gi, followUpDate || 'soon')
      .replace(/\{\{Pending Amount\}\}/gi, formatINR(pendingAmount));
    setMessage(rendered);
  };

  const handleSend = async () => {
    setError('');
    if (!phone.trim()) {
      setError('Please enter a valid WhatsApp number (with country code, e.g. 919876543210).');
      return;
    }
    if (!message.trim()) {
      setError('Message cannot be empty.');
      return;
    }

    setSending(true);
    try {
      const res = await api<{ wa_url: string }>('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          client_id: clientId || null,
          template_id: selectedTemplateId,
          whatsapp_number: phone,
          body: message,
        }),
      });
      if (res.wa_url) window.open(res.wa_url, '_blank', 'noopener,noreferrer');
      onSent?.();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to log WhatsApp message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">WhatsApp Click-to-Chat</h3>
              <p className="text-xs text-slate-500">To: {clientName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-xs">{error}</div>}

          <div>
            <label className="block text-xs font-medium mb-1">WhatsApp Number (e.g. 919876543210)</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="919876543210"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Select Template</label>
            <div className="flex flex-wrap gap-1.5">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTemplate(t)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                    selectedTemplateId === t.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Message Preview & Editor</label>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Click-to-Chat logs <code className="font-mono">link_opened</code> in <code className="font-mono">message_log</code>.
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-xs text-slate-500">Cancel</button>
          <button
            disabled={sending}
            onClick={handleSend}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open WhatsApp Chat
          </button>
        </div>
      </div>
    </div>
  );
}
