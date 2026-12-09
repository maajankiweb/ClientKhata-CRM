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
  CheckSquare,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, statusColor } from '../lib/format';
import { BarChart, DonutChart } from '../components/Charts';
import { CardSkeleton, PullToRefresh } from '../components/MobileUI';
import type { NavKey } from '../components/Layout';

interface DashboardPageProps {
  onNavigate: (page: NavKey, clientId?: number) => void;
  onQuickAddClient: () => void;
  onOpenWhatsApp: (client: any) => void;
}

interface LayoutItem {
  key: string;
  label: string;
  visible: boolean;
}

interface DashboardLayoutConfig {
  kpis: LayoutItem[];
  widgets: LayoutItem[];
}

export function DashboardPage({ onNavigate, onQuickAddClient, onOpenWhatsApp }: DashboardPageProps) {
  const [data, setData] = useState<any>(null);
  const [layout, setLayout] = useState<DashboardLayoutConfig | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [draftLayout, setDraftLayout] = useState<DashboardLayoutConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      await Promise.all([
        api('/api/dashboard/overview').then(setData),
        api<{ layout: DashboardLayoutConfig }>('/api/dashboard/layout').then((r) => setLayout(r.layout)),
      ]);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <CardSkeleton count={5} />;
  }

  const s = data?.stats || {};

  const kpiCatalog: Record<string, { label: string; value: any; icon: any; color: string; nav: NavKey }> = {
    totalClients: { label: 'Total Clients', value: s.totalClients ?? 0, icon: Users, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50', nav: 'clients' },
    activeClients: { label: 'Active Clients', value: s.activeClients ?? 0, icon: UserCheck, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50', nav: 'clients' },
    completedProjects: { label: 'Completed Projects', value: s.completedProjects ?? 0, icon: CheckCircle2, color: 'text-teal-600 bg-teal-50 dark:bg-teal-950/50', nav: 'completed-projects' },
    pendingProjects: { label: 'Pending Projects', value: s.pendingProjects ?? 0, icon: Clock, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50', nav: 'projects' },
    newLeads: { label: 'New Leads', value: s.newLeads ?? 0, icon: UserPlus, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/50', nav: 'leads' },
    potentialClients: { label: 'Potential Clients', value: s.potentialClients ?? 0, icon: Sparkles, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50', nav: 'leads' },
    followupsDueToday: { label: 'Follow-ups Today', value: s.followupsDueToday ?? 0, icon: CalendarClock, color: 'text-orange-600 bg-orange-50 dark:bg-orange-950/50', nav: 'followups' },
    overdueFollowups: { label: 'Overdue Follow-ups', value: s.overdueFollowups ?? 0, icon: AlertTriangle, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50', nav: 'followups' },
    totalRevenue: { label: 'Total Revenue', value: formatINR(s.totalRevenue), icon: IndianRupee, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50', nav: 'payments' },
    pendingPayments: { label: 'Pending Payments', value: formatINR(s.pendingPayments), icon: Wallet, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50', nav: 'payments' },
    monthlyRevenue: { label: 'Monthly Revenue', value: formatINR(s.monthlyRevenue), icon: TrendingUp, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50', nav: 'analytics' },
    conversionRate: { label: 'Conversion Rate', value: `${s.conversionRate ?? 0}%`, icon: Percent, color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/50', nav: 'analytics' },
    newClientsThisMonth: { label: 'New This Month', value: s.newClientsThisMonth ?? 0, icon: Users, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50', nav: 'clients' },
    reportsDelivered: { label: 'Reports Delivered', value: s.reportsDelivered ?? 0, icon: FileCheck2, color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/50', nav: 'reports' },
    pipelineValue: { label: 'Pipeline Value', value: formatINR(s.pipelineValue), icon: TrendingUp, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50', nav: 'leads' },
    myTasksCount: { label: 'My Open Tasks', value: s.myTasksCount ?? 0, icon: CheckSquare, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50', nav: 'tasks' },
    overdueTasksCount: { label: 'Overdue Tasks', value: s.overdueTasksCount ?? 0, icon: AlertTriangle, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50', nav: 'tasks' },
  };

  const activeKpis = (layout?.kpis || Object.keys(kpiCatalog).map((k) => ({ key: k, label: kpiCatalog[k].label, visible: true })))
    .filter((item) => item.visible && kpiCatalog[item.key]);

  const activeWidgets = (
    layout?.widgets || [
      { key: 'revenueChart', label: 'Monthly Revenue Analytics', visible: true },
      { key: 'projectDistChart', label: 'Project Status Distribution', visible: true },
      { key: 'myTasks', label: 'My Tasks', visible: true },
      { key: 'overdueTasks', label: 'Overdue Tasks', visible: true },
      { key: 'upcomingFollowups', label: 'Upcoming & Due Follow-ups', visible: true },
      { key: 'recentActivities', label: 'Recent Client Activities', visible: true },
      { key: 'recentClients', label: 'Recently Added Clients', visible: true },
      { key: 'recentCompletedProjects', label: 'Recent Completed Projects', visible: true },
    ]
  ).filter((w) => w.visible);

  const renderWidget = (key: string) => {
    if (key === 'revenueChart') {
      return (
        <div key={key} className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Monthly Revenue Analytics</h2>
            <span className="text-xs text-slate-400">Payments with known date</span>
          </div>
          <BarChart data={data?.charts?.monthlyRevenueSeries || []} valueKey="revenue" labelKey="month" color="#6366f1" formatValue={(v) => formatINR(v)} />
        </div>
      );
    }
    if (key === 'projectDistChart') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold mb-2">Project Status Distribution</h2>
          <DonutChart data={data?.charts?.projectStatusDist || []} />
        </div>
      );
    }
    if (key === 'myTasks') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">My Tasks</h2>
            <button onClick={() => onNavigate('tasks')} className="text-xs text-indigo-600 hover:underline cursor-pointer">Manage Tasks</button>
          </div>
          <div className="space-y-2">
            {(data?.myTasks || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No open tasks assigned to you.</p>
            ) : (
              data.myTasks.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{t.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">{t.client_name || t.project_name || t.code}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(t.priority)}`}>{t.priority}</span>
                    <span className={`text-[11px] ${t.is_overdue ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>{formatDate(t.due_date)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }
    if (key === 'overdueTasks') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Overdue Tasks</h2>
            <button onClick={() => onNavigate('tasks')} className="text-xs text-rose-600 hover:underline cursor-pointer">View All</button>
          </div>
          <div className="space-y-2">
            {(data?.overdueTasks || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No overdue tasks.</p>
            ) : (
              data.overdueTasks.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/50 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate text-rose-900 dark:text-rose-200">{t.title}</div>
                    <div className="text-[11px] text-rose-600/80 truncate">{t.assigned_name || 'Unassigned'} • {t.client_name || t.project_name || t.code}</div>
                  </div>
                  <span className="text-[11px] font-semibold text-rose-600 shrink-0">{formatDate(t.due_date)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }
    if (key === 'upcomingFollowups') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Upcoming & Due Follow-ups</h2>
            <button onClick={() => onNavigate('followups')} className="text-xs text-indigo-600 hover:underline cursor-pointer">View all</button>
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
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(f.bucket)}`}>{f.bucket}</span>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{f.next_action || 'Follow-up scheduled'}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{formatDate(f.due_date)}</span>
                    {f.whatsapp && (
                      <button
                        onClick={() => onOpenWhatsApp({ id: f.client_id, name: f.client_name, business_name: f.business_name, whatsapp: f.whatsapp, next_followup_date: f.due_date })}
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
      );
    }
    if (key === 'recentActivities') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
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
      );
    }
    if (key === 'recentClients') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recently Added Clients</h2>
            <button onClick={() => onNavigate('clients')} className="text-xs text-indigo-600 hover:underline cursor-pointer">All Clients</button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentClients || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No clients yet.</p>
            ) : (
              data.recentClients.map((c: any) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button onClick={() => onNavigate('client-profile', c.id)} className="text-left min-w-0 hover:text-indigo-600 cursor-pointer">
                    <div className="text-sm font-medium truncate">{c.name}</div>
                    <div className="text-xs text-slate-500 truncate">{c.business_name || c.city || c.code}</div>
                  </button>
                  <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusColor(c.status_name)}`}>{c.status_name}</span>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }
    if (key === 'recentCompletedProjects') {
      return (
        <div key={key} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent Completed Projects</h2>
            <button onClick={() => onNavigate('completed-projects')} className="text-xs text-indigo-600 hover:underline cursor-pointer">View Portfolio</button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentCompletedProjects || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No completed projects yet.</p>
            ) : (
              data.recentCompletedProjects.map((p: any) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{p.name}</div>
                    <div className="text-xs text-slate-500 truncate">{p.client_name} • Completed {formatDate(p.completed_date)}</div>
                  </div>
                  <span className="text-xs font-semibold text-emerald-600">{formatINR(p.budget)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  const openCustomize = () => {
    setDraftLayout(JSON.parse(JSON.stringify(layout)));
    setCustomizing(true);
  };

  const moveItem = (section: 'kpis' | 'widgets', index: number, dir: -1 | 1) => {
    if (!draftLayout) return;
    const list = [...draftLayout[section]];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    setDraftLayout({ ...draftLayout, [section]: list });
  };

  const toggleItem = (section: 'kpis' | 'widgets', index: number) => {
    if (!draftLayout) return;
    const list = draftLayout[section].map((item, i) => (i === index ? { ...item, visible: !item.visible } : item));
    setDraftLayout({ ...draftLayout, [section]: list });
  };

  const saveLayout = async () => {
    if (!draftLayout) return;
    const res = await api<{ layout: DashboardLayoutConfig }>('/api/dashboard/layout', {
      method: 'PUT',
      body: JSON.stringify({ layout: draftLayout }),
    });
    setLayout(res.layout);
    setCustomizing(false);
  };

  return (
    <PullToRefresh onRefresh={load}>
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Business Overview</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Local-first company metrics from <code className="font-mono text-xs">data/crm.db</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onQuickAddClient}
            className="touch-target hidden md:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Client / Lead
          </button>
          <button
            onClick={() => onNavigate('followups')}
            className="touch-target hidden md:flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
          >
            <CalendarClock className="w-4 h-4 text-amber-500" /> Follow-ups
          </button>
          <button
            onClick={() => onNavigate('meetings')}
            className="touch-target hidden md:flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
          >
            <Handshake className="w-4 h-4 text-emerald-500" /> Log Meeting
          </button>
          <button
            onClick={openCustomize}
            className="touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-indigo-500" /> Customize
          </button>
        </div>
      </div>

      {/* Today Screen on Mobile — first thing the user sees on phones */}
      <section aria-label="Today Queue" className="md:hidden space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Today at a Glance
          </h2>
          <span className="text-[11px] text-slate-400">{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('followups')}
            className="touch-target p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-left cursor-pointer"
          >
            <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">Follow-ups due today</div>
            <div className="text-2xl font-extrabold text-indigo-700 dark:text-indigo-200 mt-1">{s.followupsDueToday ?? 0}</div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('followups')}
            className="touch-target p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-left cursor-pointer"
          >
            <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300">Overdue</div>
            <div className="text-2xl font-extrabold text-rose-700 dark:text-rose-200 mt-1">{s.overdueFollowups ?? 0}</div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="touch-target p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-left cursor-pointer"
          >
            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">Payments due</div>
            <div className="text-xl font-extrabold text-amber-700 dark:text-amber-200 mt-1 truncate">{formatINR(s.pendingPayments)}</div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="touch-target p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-left cursor-pointer"
          >
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Tasks ({s.overdueTasksCount ?? 0} overdue)</div>
            <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-200 mt-1">{s.myTasksCount ?? 0}</div>
          </button>
        </div>
      </section>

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
      {activeKpis.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {activeKpis.map((item) => {
            const kpi = kpiCatalog[item.key];
            const Icon = kpi.icon;
            return (
              <button
                key={item.key}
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
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.label || kpi.label}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Charts & Widgets in user-configured order */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {activeWidgets.map((w) => {
          if (w.key === 'revenueChart' || w.key === 'projectDistChart') {
            return renderWidget(w.key);
          }
          return null;
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {activeWidgets
          .filter((w) => w.key !== 'revenueChart' && w.key !== 'projectDistChart')
          .map((w) => renderWidget(w.key))}
      </div>

      {/* Customize Dashboard Modal */}
      {customizing && draftLayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold">Customize Dashboard Cards & Charts</h3>
              <button onClick={() => setCustomizing(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2">
                <div className="font-semibold text-slate-700 dark:text-slate-200">KPI Cards</div>
                {draftLayout.kpis.map((item, idx) => (
                  <div key={item.key} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <label className="flex items-center gap-2 cursor-pointer truncate">
                      <input type="checkbox" checked={item.visible} onChange={() => toggleItem('kpis', idx)} />
                      <span className="truncate">{item.label}</span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => moveItem('kpis', idx, -1)} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                      <button type="button" onClick={() => moveItem('kpis', idx, 1)} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="font-semibold text-slate-700 dark:text-slate-200">Charts & Widgets</div>
                {draftLayout.widgets.map((item, idx) => (
                  <div key={item.key} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <label className="flex items-center gap-2 cursor-pointer truncate">
                      <input type="checkbox" checked={item.visible} onChange={() => toggleItem('widgets', idx)} />
                      <span className="truncate">{item.label}</span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => moveItem('widgets', idx, -1)} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                      <button type="button" onClick={() => moveItem('widgets', idx, 1)} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 text-xs">
              <button onClick={() => setCustomizing(false)} className="px-4 py-2 text-slate-500 cursor-pointer">Cancel</button>
              <button onClick={saveLayout} className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer">Save Layout</button>
            </div>
          </div>
        </div>
      )}
    </div>
    </PullToRefresh>
  );
}
