import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  MessageCircle,
  ArrowRight,
  Kanban,
  LayoutGrid,
  Briefcase,
  CalendarClock,
  GripVertical,
  X,
  Edit,
  Trash2,
  Phone,
  HelpCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import { parseCustomData, useMetadata } from '../context/MetadataContext';
import { useFeedback } from '../context/FeedbackContext';
import { MetadataCustomFields } from '../components/MetadataCustomFields';
import { BottomSheet } from '../components/MobileUI';
import type { Client, Deal, StatusItem, User } from '../types';

interface LeadsPageProps {
  onOpenProfile: (id: number) => void;
  onAddLead: () => void;
  onEditLead: (client: Client) => void;
  onOpenWhatsApp: (client: Client) => void;
  refreshKey: number;
}

export function LeadsPage({ onOpenProfile, onAddLead, onEditLead, onOpenWhatsApp, refreshKey }: LeadsPageProps) {
  const { getFieldLabel, getCustomFields } = useMetadata();
  const { toast } = useFeedback();
  const [clients, setClients] = useState<Client[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'leads-kanban' | 'deals-kanban' | 'cards'>('leads-kanban');
  const [activeStatusId, setActiveStatusId] = useState<number | 'All'>('All');
  const [showDealsGuide, setShowDealsGuide] = useState(false);

  // Drag state
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<number | null>(null);

  // Lost reason prompt when moving into a closed stage
  const [lostPrompt, setLostPrompt] = useState<{
    kind: 'client' | 'deal';
    id: number;
    statusId: number;
    name: string;
    reason: string;
  } | null>(null);

  // Deal form modal
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [dealForm, setDealForm] = useState<any>({});
  const [dealCustom, setDealCustom] = useState<Record<string, any>>({});
  const [dealError, setDealError] = useState('');
  const [savingDeal, setSavingDeal] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api<{ clients: Client[] }>('/api/clients?archived=0').then((r) => setClients(r.clients)),
      api<{ deals: Deal[] }>('/api/deals').then((r) => setDeals(r.deals)),
      api<{ statuses: StatusItem[] }>('/api/clients/statuses').then((r) => setStatuses(r.statuses)),
      api<{ users: User[] }>('/api/auth/users').then((r) => setUsers(r.users)),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const moveLeadStage = async (clientId: number, statusId: number, lostReason?: string) => {
    const targetStage = statuses.find((s) => s.id === statusId);
    const client = clients.find((c) => c.id === clientId);
    if (!client || client.status_id === statusId) return;

    if (targetStage?.is_closed === 1 && lostReason === undefined) {
      setLostPrompt({
        kind: 'client',
        id: clientId,
        statusId,
        name: client.name,
        reason: client.lost_reason || '',
      });
      return;
    }

    await api(`/api/clients/${clientId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status_id: statusId,
        ...(lostReason !== undefined ? { lost_reason: lostReason } : {}),
      }),
    });
    load();
  };

  const moveDealStage = async (dealId: number, statusId: number, lostReason?: string) => {
    const targetStage = statuses.find((s) => s.id === statusId);
    const deal = deals.find((d) => d.id === dealId);
    if (!deal || deal.status_id === statusId) return;

    if (targetStage?.is_closed === 1 && lostReason === undefined) {
      setLostPrompt({
        kind: 'deal',
        id: dealId,
        statusId,
        name: deal.title,
        reason: deal.lost_reason || '',
      });
      return;
    }

    await api(`/api/deals/${dealId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status_id: statusId,
        ...(lostReason !== undefined ? { lost_reason: lostReason } : {}),
      }),
    });
    load();
  };

  const openNewDeal = () => {
    setEditingDeal(null);
    setDealForm({
      client_id: clients[0]?.id || '',
      title: '',
      service: '',
      status_id: 1,
      deal_value: 0,
      probability: 25,
      expected_close_date: '',
      next_followup_date: '',
      lost_reason: '',
      assigned_to: '',
      notes: '',
    });
    setDealCustom({});
    setDealError('');
    setDealModalOpen(true);
  };

  const openEditDeal = (d: Deal) => {
    setEditingDeal(d);
    setDealForm({ ...d, assigned_to: d.assigned_to || '' });
    setDealCustom(parseCustomData(d.custom_data));
    setDealError('');
    setDealModalOpen(true);
  };

  const saveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setDealError('');
    if (!dealForm.title?.trim() || !dealForm.client_id) {
      setDealError('Deal Title and Client are required.');
      return;
    }
    setSavingDeal(true);
    try {
      const payload = { ...dealForm, custom_data: dealCustom };
      if (editingDeal) {
        await api(`/api/deals/${editingDeal.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api('/api/deals', { method: 'POST', body: JSON.stringify(payload) });
      }
      setDealModalOpen(false);
      load();
    } catch (err: any) {
      setDealError(err.message || 'Failed to save deal');
    } finally {
      setSavingDeal(false);
    }
  };

  const deleteDeal = async (id: number) => {
    if (!confirm('Delete this deal?')) return;
    await api(`/api/deals/${id}`, { method: 'DELETE' });
    toast('Deal deleted', 'info');
    load();
  };

  const deleteLead = async (client: Client) => {
    if (!confirm(`Delete "${client.name}" (${client.code}) permanently? This also removes linked follow-ups and deals.`)) {
      return;
    }
    try {
      await api(`/api/clients/${client.id}`, { method: 'DELETE' });
      toast('Lead deleted', 'info');
      load();
    } catch (err: any) {
      toast(err.message || 'Failed to delete lead', 'error');
    }
  };

  const pipelineSummary = useMemo(() => {
    const items = mode === 'deals-kanban' ? deals : clients;
    const total = items.reduce((s, it: any) => s + Number(it.deal_value || 0), 0);
    const weighted = items.reduce(
      (s, it: any) => s + Math.round((Number(it.deal_value || 0) * Number(it.probability ?? 20)) / 100),
      0
    );
    return { total, weighted, count: items.length };
  }, [mode, clients, deals]);

  const filteredCards = activeStatusId === 'All' ? clients : clients.filter((c) => c.status_id === activeStatusId);
  const dealCustomFields = getCustomFields('deals');

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Pipeline, Leads & Deals</h1>
          <p className="text-sm text-slate-500">
            Drag and drop leads or deals across stages. Pipeline total:{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">{formatINR(pipelineSummary.total)}</span>
            {' '}• Weighted:{' '}
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">{formatINR(pipelineSummary.weighted)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs">
            <button
              onClick={() => setMode('leads-kanban')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                mode === 'leads-kanban' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" /> Leads Kanban
            </button>
            <button
              onClick={() => setMode('deals-kanban')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                mode === 'deals-kanban' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" /> Deals ({deals.length})
            </button>
            <button
              onClick={() => setMode('cards')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                mode === 'cards' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
          </div>
          <button
            onClick={openNewDeal}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Deal
          </button>
          <button
            onClick={onAddLead}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add New Lead
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-14 text-center text-sm text-slate-400">Loading pipeline...</div>
      ) : mode === 'leads-kanban' ? (
        <div className="space-y-2">
          <div className="md:hidden text-[11px] text-slate-400">
            Swipe horizontally between stages or use &ldquo;Move to&rdquo; on any card.
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-4 snap-x snap-mandatory touch-pan-x">
            {statuses.map((st) => {
              const colItems = clients.filter((c) => c.status_id === st.id);
              const stageTotal = colItems.reduce((sum, c) => sum + Number(c.deal_value || 0), 0);
              const stageWeighted = colItems.reduce(
                (sum, c) => sum + Math.round((Number(c.deal_value || 0) * Number(c.probability ?? 20)) / 100),
                0
              );
              const isOver = dragOverStageId === st.id;

              return (
                <div
                  key={st.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStageId(st.id);
                  }}
                  onDragLeave={() => setDragOverStageId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStageId(null);
                    const id = draggedId ?? Number(e.dataTransfer.getData('text/plain'));
                    setDraggedId(null);
                    if (id) moveLeadStage(id, st.id);
                  }}
                  className={`w-[84vw] sm:w-72 snap-center shrink-0 rounded-2xl border p-3 space-y-3 transition ${
                  isOver
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400'
                    : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="px-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{st.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Total: <strong className="text-slate-700 dark:text-slate-300">{formatINR(stageTotal)}</strong></span>
                    <span>Wtd: {formatINR(stageWeighted)}</span>
                  </div>
                </div>

                <div className="space-y-2.5 min-h-[120px]">
                  {colItems.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      Drop lead here
                    </div>
                  ) : (
                    colItems.map((c) => (
                      <div
                        key={c.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedId(c.id);
                          e.dataTransfer.setData('text/plain', String(c.id));
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverStageId(null);
                        }}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2 text-xs cursor-grab active:cursor-grabbing hover:border-indigo-300 dark:hover:border-indigo-700 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            onClick={() => onOpenProfile(c.id)}
                            className="text-left min-w-0 hover:text-indigo-600 cursor-pointer"
                          >
                            <div className="font-semibold truncate">{c.name}</div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {c.business_name || c.code}
                            </div>
                          </button>
                          <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0 mt-0.5" />
                        </div>

                        <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                          <div className="truncate">
                            <span className="text-slate-400">Service:</span> {c.service_required || '—'}
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {formatINR(c.deal_value || c.total_budget || 0)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium">
                              {c.probability ?? 20}% prob
                            </span>
                          </div>
                          {c.next_followup_date && (
                            <div className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                              <CalendarClock className="w-3 h-3" />
                              Follow-up: {formatDate(c.next_followup_date)}
                            </div>
                          )}
                          {c.lost_reason && st.is_closed === 1 && (
                            <div className="text-[10px] text-rose-500 truncate">Reason: {c.lost_reason}</div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          <select
                            aria-label="Move to stage"
                            value={c.status_id}
                            onChange={(e) => moveLeadStage(c.id, Number(e.target.value))}
                            className="w-full min-h-[38px] px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                          >
                            {statuses.map((opt) => (
                              <option key={opt.id} value={opt.id}>Move to: {opt.name}</option>
                            ))}
                          </select>
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              {(c.phone || c.whatsapp) && (
                                <a
                                  href={`tel:${(c.phone || c.whatsapp || '').replace(/[^\d+]/g, '')}`}
                                  title="Call"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-950/50"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {(c.whatsapp || c.phone) && (
                                <button
                                  type="button"
                                  onClick={() => onOpenWhatsApp(c)}
                                  title="WhatsApp"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/50 cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditLead(c)}
                                title="Edit Lead"
                                aria-label={`Edit ${c.name}`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteLead(c)}
                                title="Delete Lead"
                                aria-label={`Delete ${c.name}`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 hover:bg-rose-100 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenProfile(c.id)}
                                title="Open Client"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      ) : mode === 'deals-kanban' ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-indigo-600" /> How Deals Work in ClientKhata
              </div>
              <button
                type="button"
                onClick={() => setShowDealsGuide((v) => !v)}
                className="text-indigo-600 dark:text-indigo-300 font-semibold hover:underline cursor-pointer"
              >
                {showDealsGuide ? 'Hide Guide' : 'Show Steps'}
              </button>
            </div>
            {(showDealsGuide || deals.length === 0) && (
              <ol className="list-decimal pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                <li><strong>First add a Lead/Client</strong> (+ Add New Lead) if the contact is not saved yet.</li>
                <li><strong>Click &ldquo;Add Deal&rdquo;</strong> to track each separate service pitch or renewal (e.g. Website + SEO Retainer) under that Client with its Deal Value (₹), Win Probability %, and Expected Close Date.</li>
                <li><strong>Move stages cleanly:</strong> Drag cards on desktop or select a stage dropdown on mobile; moving to Won/Lost records a closing reason without affecting other deals for the same client.</li>
              </ol>
            )}
          </div>

        {deals.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <Briefcase className="w-8 h-8 text-indigo-500 mx-auto" />
            <div className="text-sm font-semibold">No separate deals created yet</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use Deals when one client has multiple separate proposals or retainers you want to track individually in your pipeline.
            </p>
            <button
              onClick={openNewDeal}
              className="touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create First Deal
            </button>
          </div>
        ) : (
          <div className="flex gap-3.5 overflow-x-auto pb-4 snap-x snap-mandatory touch-pan-x">
            {statuses.map((st) => {
              const colDeals = deals.filter((d) => d.status_id === st.id);
              const stageTotal = colDeals.reduce((sum, d) => sum + Number(d.deal_value || 0), 0);
              const stageWeighted = colDeals.reduce(
                (sum, d) => sum + Math.round((Number(d.deal_value || 0) * Number(d.probability ?? 20)) / 100),
                0
              );
              const isOver = dragOverStageId === st.id;

              return (
                <div
                  key={st.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStageId(st.id);
                  }}
                  onDragLeave={() => setDragOverStageId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStageId(null);
                    const id = draggedId ?? Number(e.dataTransfer.getData('text/plain'));
                    setDraggedId(null);
                    if (id) moveDealStage(id, st.id);
                  }}
                  className={`w-72 shrink-0 rounded-2xl border p-3 space-y-3 transition ${
                    isOver
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400'
                      : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="px-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{st.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {colDeals.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Total: <strong className="text-slate-700 dark:text-slate-300">{formatINR(stageTotal)}</strong></span>
                      <span>Wtd: {formatINR(stageWeighted)}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 min-h-[120px]">
                    {colDeals.map((d) => (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedId(d.id);
                          e.dataTransfer.setData('text/plain', String(d.id));
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverStageId(null);
                        }}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2 text-xs cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{d.title}</div>
                            <button
                              onClick={() => onOpenProfile(d.client_id)}
                              className="text-[11px] text-indigo-600 hover:underline truncate cursor-pointer"
                            >
                              {d.client_name} ({d.code})
                            </button>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={() => openEditDeal(d)} className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer">
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => deleteDeal(d.id)} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                          <div>Service: {d.service || '—'}</div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-emerald-600">{formatINR(d.deal_value)}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                              {d.probability}%
                            </span>
                          </div>
                          {d.expected_close_date && (
                            <div className="text-[11px] text-slate-400">Close: {formatDate(d.expected_close_date)}</div>
                          )}
                          {d.next_followup_date && (
                            <div className="text-[11px] text-amber-600">Follow-up: {formatDate(d.next_followup_date)}</div>
                          )}
                          {d.lost_reason && st.is_closed === 1 && (
                            <div className="text-[10px] text-rose-500 truncate">Reason: {d.lost_reason}</div>
                          )}
                        </div>

                        <select
                          value={d.status_id}
                          onChange={(e) => moveDealStage(d.id, Number(e.target.value))}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                        >
                          {statuses.map((opt) => (
                            <option key={opt.id} value={opt.id}>{opt.name}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      ) : (
        <>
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

          {filteredCards.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
              No leads in this stage yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredCards.map((c) => (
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
                      <div>Source: {c.source} • Deal: {formatINR(c.deal_value || c.total_budget || 0)} ({c.probability ?? 20}%)</div>
                      {c.next_followup_date && <div>Next Follow-up: {formatDate(c.next_followup_date)}</div>}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <select
                      aria-label="Move to stage"
                      value={c.status_id}
                      onChange={(e) => moveLeadStage(c.id, Number(e.target.value))}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    >
                      {statuses.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                    </select>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {(c.phone || c.whatsapp) && (
                          <a
                            href={`tel:${(c.phone || c.whatsapp || '').replace(/[^\d+]/g, '')}`}
                            title="Call"
                            className="touch-target px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" /> Call
                          </a>
                        )}
                        {(c.whatsapp || c.phone) && (
                          <button type="button" onClick={() => onOpenWhatsApp(c)} title="WhatsApp" className="touch-target p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/50 cursor-pointer flex items-center justify-center">
                            <MessageCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => onEditLead(c)} title="Edit Lead" aria-label={`Edit ${c.name}`} className="touch-target p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-indigo-600 cursor-pointer flex items-center justify-center">
                          <Edit className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => deleteLead(c)} title="Delete Lead" aria-label={`Delete ${c.name}`} className="touch-target p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 hover:bg-rose-100 cursor-pointer flex items-center justify-center">
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => onOpenProfile(c.id)} title="Open Profile" className="touch-target p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer flex items-center justify-center">
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Lost Reason Modal */}
      {lostPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Reason for Closing "{lostPrompt.name}"</h3>
              <button onClick={() => setLostPrompt(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input
              autoFocus
              placeholder="e.g. Budget mismatch, timing, chose competitor..."
              value={lostPrompt.reason}
              onChange={(e) => setLostPrompt({ ...lostPrompt, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setLostPrompt(null)} className="px-3 py-2 text-slate-500 cursor-pointer">Cancel</button>
              <button
                onClick={async () => {
                  const p = lostPrompt;
                  setLostPrompt(null);
                  if (p.kind === 'client') await moveLeadStage(p.id, p.statusId, p.reason);
                  else await moveDealStage(p.id, p.statusId, p.reason);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Confirm Stage Change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deal Create / Edit Modal */}
      {dealModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold">{editingDeal ? `Edit Deal (${editingDeal.code})` : 'Create New Deal'}</h3>
              <button onClick={() => setDealModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={saveDeal} className="flex-1 overflow-y-auto p-6 space-y-3 text-xs">
              {dealError && <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600">{dealError}</div>}
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('deals', 'client_id', 'Client')} *</label>
                <select
                  required
                  value={dealForm.client_id || ''}
                  onChange={(e) => setDealForm({ ...dealForm, client_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">-- Select Client --</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('deals', 'title', 'Deal Title')} *</label>
                <input
                  required
                  value={dealForm.title || ''}
                  onChange={(e) => setDealForm({ ...dealForm, title: e.target.value })}
                  placeholder="Website Redesign Retainer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('deals', 'service', 'Service')}</label>
                  <input
                    value={dealForm.service || ''}
                    onChange={(e) => setDealForm({ ...dealForm, service: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('deals', 'status_id', 'Stage')}</label>
                  <select
                    value={dealForm.status_id || 1}
                    onChange={(e) => setDealForm({ ...dealForm, status_id: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('deals', 'deal_value', 'Deal Value (₹)')}</label>
                  <input
                    type="number"
                    min={0}
                    value={dealForm.deal_value ?? 0}
                    onChange={(e) => setDealForm({ ...dealForm, deal_value: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('deals', 'probability', 'Probability (%)')}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={dealForm.probability ?? 20}
                    onChange={(e) => setDealForm({ ...dealForm, probability: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('deals', 'expected_close_date', 'Expected Close Date')}</label>
                  <input
                    type="date"
                    value={dealForm.expected_close_date || ''}
                    onChange={(e) => setDealForm({ ...dealForm, expected_close_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{getFieldLabel('deals', 'next_followup_date', 'Next Follow-up Date')}</label>
                  <input
                    type="date"
                    value={dealForm.next_followup_date || ''}
                    onChange={(e) => setDealForm({ ...dealForm, next_followup_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('deals', 'assigned_to', 'Owner')}</label>
                <select
                  value={dealForm.assigned_to || ''}
                  onChange={(e) => setDealForm({ ...dealForm, assigned_to: e.target.value ? Number(e.target.value) : '' })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">-- Current User --</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('deals', 'lost_reason', 'Lost Reason')}</label>
                <input
                  value={dealForm.lost_reason || ''}
                  onChange={(e) => setDealForm({ ...dealForm, lost_reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">{getFieldLabel('deals', 'notes', 'Notes')}</label>
                <textarea
                  rows={2}
                  value={dealForm.notes || ''}
                  onChange={(e) => setDealForm({ ...dealForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <MetadataCustomFields
                fields={dealCustomFields}
                values={dealCustom}
                onChange={(k, v) => setDealCustom((prev) => ({ ...prev, [k]: v }))}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setDealModalOpen(false)} className="px-4 py-2 text-slate-500 cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingDeal} className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer disabled:opacity-50">
                  {savingDeal ? 'Saving...' : editingDeal ? 'Save Deal' : 'Create Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
