import React, { useEffect, useMemo, useState } from 'react';
import { Search, Plus, MessageCircle, Edit, Archive, Trash2, Download, Eye, ArrowUpDown, Phone, SlidersHorizontal, CalendarClock } from 'lucide-react';
import { api } from '../lib/api';
import { CLIENT_SOURCES, formatDate, formatINR, statusColor } from '../lib/format';
import { parseCustomData, useMetadata } from '../context/MetadataContext';
import { BottomSheet, CardSkeleton, PullToRefresh } from '../components/MobileUI';
import type { Client, StatusItem } from '../types';

interface ClientsPageProps {
  onOpenProfile: (id: number) => void;
  onAddClient: () => void;
  onEditClient: (client: Client) => void;
  onOpenWhatsApp: (client: Client) => void;
  refreshKey: number;
}

export function ClientsPage({ onOpenProfile, onAddClient, onEditClient, onOpenWhatsApp, refreshKey }: ClientsPageProps) {
  const { getCustomFields, getFieldLabel } = useMetadata();
  const [clients, setClients] = useState<Client[]>([]);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusId, setStatusId] = useState('');
  const [source, setSource] = useState('');
  const [customFilters, setCustomFilters] = useState<Record<string, string>>({});
  const [showArchived, setShowArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [sortBy, setSortBy] = useState<'id' | 'name' | 'total_budget' | 'total_due'>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const pageSize = 10;

  useEffect(() => {
    api<{ statuses: StatusItem[] }>('/api/clients/statuses').then((r) => setStatuses(r.statuses)).catch(() => {});
  }, []);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams({
      search,
      status_id: statusId,
      source,
      archived: showArchived ? '1' : '0',
    });
    try {
      const res = await api<{ clients: Client[] }>(`/api/clients?${params.toString()}`);
      setClients(res.clients);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [search, statusId, source, showArchived, refreshKey]);

  const customFields = getCustomFields('clients');
  const listCustomFields = customFields.filter((f) => f.showInList);
  const filterCustomFields = customFields.filter((f) => f.filterable);

  const sorted = useMemo(() => {
    const filtered = clients.filter((c) => {
      const data = parseCustomData(c.custom_data);
      for (const cf of filterCustomFields) {
        const fVal = customFilters[cf.name];
        if (!fVal) continue;
        const raw = data[cf.name];
        if (cf.type === 'checkbox') {
          if (fVal === 'true' && !raw) return false;
          if (fVal === 'false' && raw) return false;
        } else if (!String(raw ?? '').toLowerCase().includes(fVal.toLowerCase())) {
          return false;
        }
      }
      return true;
    });
    return filtered.sort((a, b) => {
      const av = (a as any)[sortBy] ?? '';
      const bv = (b as any)[sortBy] ?? '';
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [clients, sortBy, sortDir, customFilters, filterCustomFields]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const paged = sorted.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const handleBulkStatus = async (newStatusId: string) => {
    if (!newStatusId || selectedIds.length === 0) return;
    await api('/api/clients/bulk-update', {
      method: 'POST',
      body: JSON.stringify({ ids: selectedIds, status_id: Number(newStatusId) }),
    });
    setSelectedIds([]);
    load();
  };

  const handleArchive = async (c: Client) => {
    await api(`/api/clients/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ archived: c.archived ? 0 : 1 }),
    });
    load();
  };

  const handleDelete = async (c: Client) => {
    if (!confirm(`Delete ${c.name} (${c.code}) permanently?`)) return;
    try {
      await api(`/api/clients/${c.id}`, { method: 'DELETE' });
      load();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleExport = (fmt: 'xlsx' | 'csv') => {
    window.open(`/api/data/export/clients?format=${fmt}`, '_blank');
  };

  const activeFilterCount =
    (statusId ? 1 : 0) +
    (source ? 1 : 0) +
    (showArchived ? 1 : 0) +
    Object.values(customFilters).filter(Boolean).length;

  return (
    <PullToRefresh onRefresh={load}>
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Client Management CMS</h1>
          <p className="text-xs sm:text-sm text-slate-500">All clients, leads, projects, and financial balances.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => handleExport('xlsx')} className="touch-target flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button onClick={() => handleExport('csv')} className="touch-target flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button onClick={onAddClient} className="touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
            <Plus className="w-4 h-4" /> Add Client
          </button>
        </div>
      </div>

      {/* Search + Mobile Filter Trigger / Desktop Inline Filters */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, code, phone, city..."
            className="w-full min-h-[44px] md:min-h-[38px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-xs outline-none focus:border-indigo-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className="md:hidden touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
          Filters
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px]">{activeFilterCount}</span>
          )}
        </button>

        <div className="hidden md:flex flex-wrap items-center gap-2.5">
        <select value={statusId} onChange={(e) => setStatusId(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
          <option value="">All Statuses</option>
          {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        <select value={source} onChange={(e) => setSource(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
          <option value="">All Sources</option>
          {CLIENT_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>

        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Archived
        </label>

        {filterCustomFields.map((cf) =>
          cf.type === 'select' ? (
            <select
              key={cf.name}
              value={customFilters[cf.name] || ''}
              onChange={(e) => { setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value })); setPage(1); }}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              <option value="">All {cf.label}</option>
              {(cf.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
            </select>
          ) : cf.type === 'checkbox' ? (
            <select
              key={cf.name}
              value={customFilters[cf.name] || ''}
              onChange={(e) => { setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value })); setPage(1); }}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              <option value="">{cf.label}: Any</option>
              <option value="true">{cf.label}: Yes</option>
              <option value="false">{cf.label}: No</option>
            </select>
          ) : (
            <input
              key={cf.name}
              value={customFilters[cf.name] || ''}
              onChange={(e) => { setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value })); setPage(1); }}
              placeholder={`Filter ${cf.label}...`}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-36"
            />
          )
        )}
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-indigo-700">{selectedIds.length} selected</span>
          <div className="flex items-center gap-2">
            <select defaultValue="" onChange={(e) => handleBulkStatus(e.target.value)} className="px-2.5 py-1 rounded-lg border bg-white dark:bg-slate-900 text-xs">
              <option value="" disabled>Change Status...</option>
              {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button onClick={() => setSelectedIds([])} className="text-slate-500 hover:underline">Clear</button>
          </div>
        </div>
      )}

      {/* Mobile (<768px) Stacked Client Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <CardSkeleton count={4} />
        ) : paged.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-400">
            No clients found.
          </div>
        ) : (
          paged.map((c) => {
            const dial = (c.phone || c.whatsapp || '').replace(/[^\d+]/g, '');
            const wa = (c.whatsapp || c.phone || '').trim();
            return (
              <div
                key={c.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => onOpenProfile(c.id)} className="text-left min-w-0 flex-1 cursor-pointer">
                    <div className="text-base font-bold text-slate-900 dark:text-white truncate">{c.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {c.code} {c.business_name ? `• ${c.business_name}` : ''}{c.city ? ` • ${c.city}` : ''}
                    </div>
                  </button>
                  <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border shrink-0 ${statusColor(c.status_name)}`}>
                    {c.status_name}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5">
                  <div>
                    <div className="text-[11px] text-slate-400">Due Amount</div>
                    <div className={`font-bold ${Number(c.total_due || 0) > 0 ? 'text-rose-600' : 'text-slate-700 dark:text-slate-200'}`}>
                      {formatINR(c.total_due)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Next Follow-up</div>
                    <div className="font-medium flex items-center gap-1 text-slate-700 dark:text-slate-200">
                      <CalendarClock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      {c.next_followup_date ? formatDate(c.next_followup_date) : 'None'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {dial && (
                    <a
                      href={`tel:${dial}`}
                      className="touch-target flex-1 min-w-[90px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold"
                    >
                      <Phone className="w-4 h-4" /> Call
                    </a>
                  )}
                  {wa && (
                    <button
                      type="button"
                      onClick={() => onOpenWhatsApp(c)}
                      className="touch-target flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" /> WhatsApp
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenProfile(c.id)}
                    aria-label="Open profile"
                    className="touch-target px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer flex items-center gap-1"
                  >
                    <Eye className="w-4 h-4" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditClient(c)}
                    aria-label="Edit client"
                    className="touch-target px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer flex items-center gap-1"
                  >
                    <Edit className="w-4 h-4" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    aria-label="Delete client"
                    className="touch-target px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-medium cursor-pointer flex items-center gap-1"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                </div>
              </div>
            );
          })
        )}

        <div className="px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>{paged.length} of {sorted.length}</span>
          <div className="flex items-center gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="touch-target px-3 py-1.5 rounded-xl border disabled:opacity-40 cursor-pointer">Prev</button>
            <span>{page}/{totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="touch-target px-3 py-1.5 rounded-xl border disabled:opacity-40 cursor-pointer">Next</button>
          </div>
        </div>
      </div>

      {/* Desktop / Tablet Table */}
      <div className="hidden md:block rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    checked={paged.length > 0 && paged.every((c) => selectedIds.includes(c.id))}
                    onChange={(e) => setSelectedIds(e.target.checked ? paged.map((c) => c.id) : [])}
                  />
                </th>
                <th className="p-3 cursor-pointer" onClick={() => toggleSort('name')}>
                  <span className="inline-flex items-center gap-1">Client <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="p-3">Contact & City</th>
                <th className="p-3">{getFieldLabel('clients', 'status_id', 'Status')}</th>
                <th className="p-3">{getFieldLabel('clients', 'service_required', 'Service')}</th>
                {listCustomFields.map((cf) => (
                  <th key={cf.name} className="p-3">{cf.label}</th>
                ))}
                <th className="p-3 cursor-pointer" onClick={() => toggleSort('total_budget')}>
                  <span className="inline-flex items-center gap-1">Budget <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="p-3 cursor-pointer" onClick={() => toggleSort('total_due')}>
                  <span className="inline-flex items-center gap-1">Due <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {loading ? (
                <tr><td colSpan={8 + listCustomFields.length} className="p-8 text-center text-slate-400">Loading clients...</td></tr>
              ) : paged.length === 0 ? (
                <tr><td colSpan={8 + listCustomFields.length} className="p-8 text-center text-slate-400">No clients found.</td></tr>
              ) : (
                paged.map((c) => {
                  const cfData = parseCustomData(c.custom_data);
                  return (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                          )
                        }
                      />
                    </td>
                    <td className="p-3">
                      <button onClick={() => onOpenProfile(c.id)} className="text-left group cursor-pointer">
                        <div className="font-semibold group-hover:text-indigo-600">{c.name}</div>
                        <div className="text-[11px] text-slate-400">{c.code} {c.business_name ? `• ${c.business_name}` : ''}</div>
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <span>{c.whatsapp || c.phone || '—'}</span>
                        {(c.whatsapp || c.phone) && (
                          <button
                            onClick={() => onOpenWhatsApp(c)}
                            title="Send WhatsApp"
                            className="p-1 rounded-md bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-400 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{c.city || c.address || '—'}</div>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(c.status_name)}`}>
                        {c.status_name}
                      </span>
                    </td>
                    <td className="p-3">{c.service_required || '—'}</td>
                    {listCustomFields.map((cf) => {
                      const v = cfData[cf.name];
                      return (
                        <td key={cf.name} className="p-3">
                          {cf.type === 'checkbox' ? (v ? 'Yes' : 'No') : v || '—'}
                        </td>
                      );
                    })}
                    <td className="p-3 font-medium">{formatINR(c.total_budget)}</td>
                    <td className="p-3 font-semibold text-rose-600">{formatINR(c.total_due)}</td>
                    <td className="p-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => onOpenProfile(c.id)} title="View Profile" className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"><Eye className="w-3.5 h-3.5" /></button>
                        <button onClick={() => onEditClient(c)} title="Edit" className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"><Edit className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleArchive(c)} title={c.archived ? 'Restore' : 'Archive'} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"><Archive className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDelete(c)} title="Delete" className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {paged.length} of {sorted.length} records</span>
          <div className="flex items-center gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 rounded border disabled:opacity-40 cursor-pointer">Prev</button>
            <span>Page {page} / {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 rounded border disabled:opacity-40 cursor-pointer">Next</button>
          </div>
        </div>
      </div>

      {/* Mobile Filter Bottom Sheet */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter & Sort Clients"
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusId('');
                setSource('');
                setShowArchived(false);
                setCustomFilters({});
                setPage(1);
              }}
              className="touch-target flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="touch-target flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
            >
              Apply Filters
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Status</label>
            <select
              value={statusId}
              onChange={(e) => { setStatusId(e.target.value); setPage(1); }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">All Statuses</option>
              {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Lead Source</label>
            <select
              value={source}
              onChange={(e) => { setSource(e.target.value); setPage(1); }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">All Sources</option>
              {CLIENT_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <label className="touch-target flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="w-4 h-4" />
            Show Archived Clients
          </label>
          {filterCustomFields.map((cf) => (
            <div key={cf.name}>
              <label className="block text-xs font-medium text-slate-500 mb-1">{cf.label}</label>
              {cf.type === 'select' ? (
                <select
                  value={customFilters[cf.name] || ''}
                  onChange={(e) => { setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value })); setPage(1); }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">All {cf.label}</option>
                  {(cf.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              ) : (
                <input
                  value={customFilters[cf.name] || ''}
                  onChange={(e) => { setCustomFilters((p) => ({ ...p, [cf.name]: e.target.value })); setPage(1); }}
                  placeholder={`Filter ${cf.label}...`}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              )}
            </div>
          ))}
        </div>
      </BottomSheet>
    </div>
    </PullToRefresh>
  );
}
