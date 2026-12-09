import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Plus, Save, Trash2 } from 'lucide-react';
import { api, getToken } from '../lib/api';
import { CLIENT_SOURCES, formatINR } from '../lib/format';
import { BarChart, DonutChart, LineChart } from './Charts';
import type { SavedReport, StatusItem, User } from '../types';

export function SavedReportsBuilder() {
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [reportName, setReportName] = useState('');
  const [entity, setEntity] = useState('clients');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [source, setSource] = useState('');
  const [status, setStatus] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [groupBy, setGroupBy] = useState('status');
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');

  const [result, setResult] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('');

  const loadSaved = () => {
    api<{ reports: SavedReport[] }>('/api/reports').then((r) => setSavedReports(r.reports)).catch(() => {});
  };

  useEffect(() => {
    loadSaved();
    api<{ statuses: StatusItem[] }>('/api/clients/statuses').then((r) => setStatuses(r.statuses)).catch(() => {});
    api<{ users: User[] }>('/api/auth/users').then((r) => setUsers(r.users)).catch(() => {});
  }, []);

  const runReport = async (override?: any) => {
    setRunning(true);
    try {
      const payload = override || { entity, dateFrom, dateTo, source, status, assigned_to: assignedTo, groupBy };
      const res = await api('/api/reports/run', { method: 'POST', body: JSON.stringify(payload) });
      setResult(res);
    } catch {
      // ignore
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runReport();
  }, [entity, dateFrom, dateTo, source, status, assignedTo, groupBy]);

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportName.trim()) {
      setMsg('Enter a report name before saving.');
      return;
    }
    await api('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        name: reportName.trim(),
        entity,
        chart_type: chartType,
        group_by: groupBy,
        filters: { dateFrom, dateTo, source, status, assigned_to: assignedTo },
      }),
    });
    setReportName('');
    setMsg('Report saved.');
    setTimeout(() => setMsg(''), 2500);
    loadSaved();
  };

  const applySaved = (rep: SavedReport) => {
    let f: any = {};
    try {
      f = JSON.parse(rep.filters_json || '{}');
    } catch {
      f = {};
    }
    setEntity(rep.entity);
    setChartType(rep.chart_type);
    setGroupBy(rep.group_by || 'status');
    setDateFrom(f.dateFrom || '');
    setDateTo(f.dateTo || '');
    setSource(f.source || '');
    setStatus(f.status || '');
    setAssignedTo(f.assigned_to || '');
  };

  const deleteSaved = async (id: number) => {
    await api(`/api/reports/${id}`, { method: 'DELETE' });
    loadSaved();
  };

  const exportUrl = (fmt: 'csv' | 'xlsx') => {
    const params = new URLSearchParams({
      format: fmt,
      entity,
      dateFrom,
      dateTo,
      source,
      status,
      assigned_to: assignedTo,
      groupBy,
      token: getToken() || '',
    });
    return `/api/reports/export?${params.toString()}`;
  };

  const columns = result?.rows?.length ? Object.keys(result.rows[0]) : [];
  const isMoney = Boolean(result?.metricField);

  return (
    <div className="space-y-5">
      {/* Saved Reports Pills */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold">Custom & Saved Reports Builder</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={exportUrl('csv')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </a>
            <a href={exportUrl('xlsx')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium">
              <Download className="w-3.5 h-3.5" /> Export Excel
            </a>
          </div>
        </div>

        {savedReports.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {savedReports.map((rep) => (
              <div key={rep.id} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">
                <button onClick={() => applySaved(rep)} className="font-medium hover:underline cursor-pointer">
                  {rep.name} ({rep.entity})
                </button>
                <button onClick={() => deleteSaved(rep.id)} className="text-rose-500 hover:text-rose-700 cursor-pointer" title="Delete saved report">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Filters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <div>
            <label className="block font-medium mb-1 text-slate-500">Dataset</label>
            <select value={entity} onChange={(e) => { setEntity(e.target.value); setStatus(''); }} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="clients">Clients & Leads</option>
              <option value="deals">Deals</option>
              <option value="projects">Projects</option>
              <option value="payments">Payments</option>
              <option value="tasks">Tasks</option>
              <option value="invoices">Invoices</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1 text-slate-500">From Date</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1 text-slate-500">To Date</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block font-medium mb-1 text-slate-500">Source</label>
            <select value={source} onChange={(e) => setSource(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="">All Sources</option>
              {CLIENT_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1 text-slate-500">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="">All Statuses</option>
              {statuses.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1 text-slate-500">Assigned User</label>
            <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="">All Users</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1 text-slate-500">Chart Output</label>
            <select value={chartType} onChange={(e) => setChartType(e.target.value as any)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="bar">Bar Chart</option>
              <option value="line">Line Chart</option>
              <option value="pie">Pie / Donut</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleSaveReport} className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            placeholder="Report name to save (e.g. Monthly Website Leads)..."
            value={reportName}
            onChange={(e) => setReportName(e.target.value)}
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <option value="status">Group by Status</option>
            <option value="source">Group by Source</option>
            <option value="assigned_user">Group by Assigned User</option>
            <option value="month">Group by Month</option>
          </select>
          <button type="submit" className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">
            <Save className="w-3.5 h-3.5" /> Save Report
          </button>
          {msg && <span className="text-emerald-600 font-medium">{msg}</span>}
        </form>
      </div>

      {/* Chart + Table Output */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-sm">
            Report Output ({result?.totalCount ?? 0} rows{isMoney ? ` • Total ${formatINR(result?.totalAmount)}` : ''})
          </span>
          {running && <span className="text-slate-400">Refreshing...</span>}
        </div>

        {chartType === 'bar' && (
          <BarChart
            data={result?.series || []}
            valueKey="value"
            labelKey="label"
            color="#6366f1"
            formatValue={(v) => (isMoney ? formatINR(v) : String(v))}
          />
        )}
        {chartType === 'line' && (
          <LineChart
            data={result?.series || []}
            valueKey="value"
            labelKey="label"
            color="#10b981"
            formatValue={(v) => (isMoney ? formatINR(v) : String(v))}
          />
        )}
        {chartType === 'pie' && <DonutChart data={result?.series || []} />}

        <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3">
          {!result?.rows || result.rows.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No matching records for the selected filters.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                  {columns.map((col) => (
                    <th key={col} className="p-2.5">{col.replace(/_/g, ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.rows.slice(0, 50).map((row: any, i: number) => (
                  <tr key={i}>
                    {columns.map((col) => (
                      <td key={col} className="p-2.5 whitespace-nowrap">
                        {row[col] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
