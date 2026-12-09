import React, { useEffect, useState } from 'react';
import {
  Users,
  UserCheck,
  CheckCircle2,
  Clock,
  UserPlus,
  Sparkles,
  CalendarClock,
  AlertTriangle,
  IndianRupee,
  Wallet,
  TrendingUp,
  Percent,
  FileCheck2,
  Plus,
  Handshake,
  MessageCircle,
  ArrowUpRight,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import { BarChart, DonutChart } from '../components/Charts';
import type { NavKey } from '../components/Layout';

interface DashboardPageProps {
  onNavigate: (page: NavKey, clientId?: number) => void;
  onQuickAddClient: () => void;
  onOpenWhatsApp: (client: any) => void;
}

export function DashboardPage({ onNavigate, onQuickAddClient, onOpenWhatsApp }: DashboardPageProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    api('/api/dashboard/overview')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading dashboard metrics...</div>;
  }

  const s = data?.stats || {};

  const kpis = [
    { label: 'Total Clients', value: s.totalClients ?? 0, icon: Users, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50', nav: 'clients' as NavKey },
    { label: 'Active Clients', value: s.activeClients ?? 0, icon: UserCheck, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50', nav: 'clients' as NavKey },
    { label: 'Completed Projects', value: s.completedProjects ?? 0, icon: CheckCircle2, color: 'text-teal-600 bg-teal-50 dark:bg-teal-950/50', nav: 'completed-projects' as NavKey },
    { label: 'Pending Projects', value: s.pendingProjects ?? 0, icon: Clock, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50', nav: 'projects' as NavKey },
    { label: 'New Leads', value: s.newLeads ?? 0, icon: UserPlus, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/50', nav: 'leads' as NavKey },
    { label: 'Potential Clients', value: s.potentialClients ?? 0, icon: Sparkles, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50', nav: 'leads' as NavKey },
    { label: 'Follow-ups Today', value: s.followupsDueToday ?? 0, icon: CalendarClock, color: 'text-orange-600 bg-orange-50 dark:bg-orange-950/50', nav: 'followups' as NavKey },
    { label: 'Overdue Follow-ups', value: s.overdueFollowups ?? 0, icon: AlertTriangle, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50', nav: 'followups' as NavKey },
    { label: 'Total Revenue', value: formatINR(s.totalRevenue), icon: IndianRupee, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50', nav: 'payments' as NavKey },
    { label: 'Pending Payments', value: formatINR(s.pendingPayments), icon: Wallet, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50', nav: 'payments' as NavKey },
    { label: 'Monthly Revenue', value: formatINR(s.monthlyRevenue), icon: TrendingUp, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50', nav: 'analytics' as NavKey },
    { label: 'Conversion Rate', value: `${s.conversionRate ?? 0}%`, icon: Percent, color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/50', nav: 'analytics' as NavKey },
    { label: 'New This Month', value: s.newClientsThisMonth ?? 0, icon: Users, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50', nav: 'clients' as NavKey },
    { label: 'Reports Delivered', value: s.reportsDelivered ?? 0, icon: FileCheck2, color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/50', nav: 'reports' as NavKey },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Business Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Local-first company metrics from <code className="font-mono text-xs">data/crm.db</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onQuickAddClient}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Client / Lead
          </button>
          <button
            onClick={() => onNavigate('followups')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
          >
            <CalendarClock className="w-4 h-4 text-amber-500" /> Follow-ups
          </button>
          <button
            onClick={() => onNavigate('meetings')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
          >
            <Handshake className="w-4 h-4 text-emerald-500" /> Log Meeting
          </button>
        </div>
      </div>

      {/* Clean empty state when database has no clients yet */}
      {s.totalClients === 0 && (
        <div className="p-5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-indigo-900 dark:text-indigo-200">Your Local Database Is Clean & Empty</h2>
            <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-0.5">
              Import your existing Excel/CSV spreadsheet or add your first client manually to populate your CRM.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('settings')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-4 h-4" /> Import Excel / CSV
            </button>
            <button
              onClick={onQuickAddClient}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-200 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Client
            </button>
          </div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => onNavigate(kpi.nav)}
              className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-xs transition group cursor-pointer"
            >
              <div className="flex items-center justify-between mb-2">
                <div className={`p-2 rounded-xl ${kpi.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-500 transition" />
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-white truncate">{kpi.value}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{kpi.label}</div>
            </button>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Monthly Revenue Analytics</h2>
            <span className="text-xs text-slate-400">Payments with known date</span>
          </div>
          <BarChart
            data={data?.charts?.monthlyRevenueSeries || []}
            valueKey="revenue"
            labelKey="month"
            color="#6366f1"
            formatValue={(v) => formatINR(v)}
          />
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-2">Project Status Distribution</h2>
          <DonutChart data={data?.charts?.projectStatusDist || []} />
        </div>
      </div>

      {/* Follow-ups & Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Upcoming & Due Follow-ups</h2>
            <button onClick={() => onNavigate('followups')} className="text-xs text-indigo-600 hover:underline cursor-pointer">
              View all
            </button>
          </div>
          <div className="space-y-2.5">
            {(data?.upcomingFollowups || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No pending follow-ups.</p>
            ) : (
              data.upcomingFollowups.map((f: any) => (
                <div key={f.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">{f.client_name}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(f.bucket)}`}>
                        {f.bucket}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{f.next_action || 'Follow-up scheduled'}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{formatDate(f.due_date)}</span>
                    {f.whatsapp && (
                      <button
                        onClick={() =>
                          onOpenWhatsApp({
                            id: f.client_id,
                            name: f.client_name,
                            business_name: f.business_name,
                            whatsapp: f.whatsapp,
                            next_followup_date: f.due_date,
                          })
                        }
                        title="Message on WhatsApp"
                        className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-400 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent Client Activities</h2>
            <span className="text-xs text-slate-400">Live Timeline</span>
          </div>
          <div className="space-y-3">
            {(data?.recentActivities || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No activities yet.</p>
            ) : (
              data.recentActivities.map((a: any) => (
                <div key={a.id} className="flex items-start gap-3">
                  <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{a.client_name} • {a.type}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">{formatDate(a.created_at)}</span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">{a.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Clients & Completed Projects */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recently Added Clients</h2>
            <button onClick={() => onNavigate('clients')} className="text-xs text-indigo-600 hover:underline cursor-pointer">
              All Clients
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentClients || []).map((c: any) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                <button onClick={() => onNavigate('client-profile', c.id)} className="text-left min-w-0 hover:text-indigo-600 cursor-pointer">
                  <div className="text-sm font-medium truncate">{c.name}</div>
                  <div className="text-xs text-slate-500 truncate">{c.business_name || c.city || c.code}</div>
                </button>
                <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(c.status_name)}`}>
                  {c.status_name}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent Completed Projects</h2>
            <button onClick={() => onNavigate('completed-projects')} className="text-xs text-indigo-600 hover:underline cursor-pointer">
              View Portfolio
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentCompletedProjects || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No completed projects yet.</p>
            ) : (
              data.recentCompletedProjects.map((p: any) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{p.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {p.client_name} • Completed {formatDate(p.completed_date)}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-emerald-600">{formatINR(p.budget)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
