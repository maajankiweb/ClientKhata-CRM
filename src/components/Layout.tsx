import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  CalendarClock,
  Handshake,
  FolderKanban,
  CheckCircle2,
  FileBarChart2,
  MessageCircle,
  IndianRupee,
  FileText,
  UserCog,
  TrendingUp,
  Bell,
  Settings,
  Search,
  Sun,
  Moon,
  LogOut,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  CheckSquare,
  Package,
  ReceiptText,
  Zap,
  LifeBuoy,
  Mail,
  ChevronRight,
  Home,
  MoreHorizontal,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useFeedback } from '../context/FeedbackContext';
import { api } from '../lib/api';
import { ROUTE_DEFS, buildPathForNav, getBreadcrumbs } from '../lib/routes';
import { BottomSheet, PwaInstallBanner } from './MobileUI';
import { QuickCreateSheet, type QuickCreateMode } from './QuickCreateSheet';

export type NavKey =
  | 'dashboard'
  | 'clients'
  | 'leads'
  | 'calendar'
  | 'tasks'
  | 'followups'
  | 'meetings'
  | 'projects'
  | 'completed-projects'
  | 'reports'
  | 'whatsapp'
  | 'email'
  | 'tickets'
  | 'payments'
  | 'services'
  | 'invoices'
  | 'documents'
  | 'workflows'
  | 'team'
  | 'analytics'
  | 'notifications'
  | 'settings'
  | 'client-profile';

interface NavItem {
  key: NavKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface LayoutProps {
  activePage: NavKey;
  selectedClientId?: number | null;
  notificationVersion?: number;
  onNavigate: (page: NavKey, clientId?: number) => void;
  onQuickAddClient: () => void;
  onDataCreated?: () => void;
  children: React.ReactNode;
}

export function Layout({
  activePage,
  selectedClientId,
  notificationVersion = 0,
  onNavigate,
  onQuickAddClient,
  onDataCreated,
  children,
}: LayoutProps) {
  const { user, logout } = useAuth();
  const { dark, preference, toggle, setPreference } = useTheme();
  const { isOffline, isReadOnlyCache, swUpdateReady, applySwUpdate, vibrate } = useFeedback();

  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [quickMode, setQuickMode] = useState<QuickCreateMode>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any>(null);

  useEffect(() => {
    api<{ unreadCount: number }>('/api/notifications?filter=unread')
      .then((res) => setUnreadCount(res.unreadCount || 0))
      .catch(() => {});
  }, [activePage, notificationVersion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      api(`/api/dashboard/search?q=${encodeURIComponent(searchQuery)}`)
        .then(setSearchResults)
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const navItems: NavItem[] = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'clients', label: 'All Clients', icon: Users },
    { key: 'leads', label: 'Leads & Pipeline', icon: UserPlus },
    { key: 'calendar', label: 'Calendar', icon: CalendarDays },
    { key: 'tasks', label: 'Tasks', icon: CheckSquare },
    { key: 'followups', label: 'Follow-ups', icon: CalendarClock },
    { key: 'meetings', label: 'Meetings & Visits', icon: Handshake },
    { key: 'projects', label: 'Projects', icon: FolderKanban },
    { key: 'completed-projects', label: 'Completed Projects', icon: CheckCircle2 },
    { key: 'reports', label: 'Reports & Portfolio', icon: FileBarChart2 },
    { key: 'whatsapp', label: 'WhatsApp Communication', icon: MessageCircle },
    { key: 'email', label: 'Email & Templates', icon: Mail },
    { key: 'tickets', label: 'Tickets & Issues', icon: LifeBuoy },
    { key: 'payments', label: 'Payments & Revenue', icon: IndianRupee },
    { key: 'invoices', label: 'Quotations & Invoices', icon: ReceiptText },
    { key: 'services', label: 'Services Catalog', icon: Package },
    { key: 'documents', label: 'Documents', icon: FileText },
    { key: 'workflows', label: 'Workflows & Lead Form', icon: Zap },
    { key: 'team', label: 'Team Management', icon: UserCog },
    { key: 'analytics', label: 'Analytics & Reports', icon: TrendingUp },
    { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  // Mobile Bottom Bar primary 4 tabs + "More" sheet
  const bottomTabs: Array<{ key: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'clients', label: 'Clients', icon: Users },
    { key: 'followups', label: 'Follow-ups', icon: CalendarClock },
    { key: 'projects', label: 'Projects', icon: FolderKanban },
  ];

  const isPrimaryTab =
    activePage === 'dashboard' ||
    activePage === 'clients' ||
    activePage === 'client-profile' ||
    activePage === 'followups' ||
    activePage === 'projects';

  const moreFeaturedKeys: NavKey[] = ['payments', 'meetings', 'reports', 'documents', 'settings'];
  const moreFeatured = navItems.filter((i) => moreFeaturedKeys.includes(i.key));
  const moreRemaining = navItems.filter(
    (i) =>
      !moreFeaturedKeys.includes(i.key) &&
      i.key !== 'dashboard' &&
      i.key !== 'clients' &&
      i.key !== 'followups' &&
      i.key !== 'projects'
  );

  const currentPageTitle =
    activePage === 'client-profile'
      ? `Client #${selectedClientId || ''}`
      : ROUTE_DEFS[activePage]?.title || 'ClientKhata';

  const SidebarInner = () => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      {/* Pinned Brand */}
      <div className={`flex items-center justify-center ${collapsed ? 'lg:justify-center lg:px-2' : 'lg:justify-between lg:px-4'} px-2 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0">
            CK
          </div>
          <div className={`min-w-0 hidden ${collapsed ? '' : 'lg:block'}`}>
            <div className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">ClientKhata</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user?.organization_name || 'Organization Workspace'}
            </div>
          </div>
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse sidebar"
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Add CTA */}
      <div className="p-3 shrink-0">
        <button
          type="button"
          onClick={onQuickAddClient}
          title="New Client / Lead"
          className={`w-full touch-target flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2.5 px-2 ${collapsed ? '' : 'lg:px-3'} shadow-sm transition cursor-pointer`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className={`truncate hidden ${collapsed ? '' : 'lg:inline'}`}>New Client / Lead</span>
        </button>
      </div>

      {/* Scrollable Nav Links */}
      <nav className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.key || (activePage === 'client-profile' && item.key === 'clients');
          const href = buildPathForNav(item.key);
          return (
            <a
              key={item.key}
              href={href}
              title={item.label}
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
                e.preventDefault();
                onNavigate(item.key);
              }}
              className={`w-full min-h-[40px] flex items-center justify-center ${
                collapsed ? 'lg:justify-center lg:px-2' : 'lg:justify-between lg:px-3'
              } px-2 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer relative ${
                active
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className={`flex items-center justify-center ${collapsed ? '' : 'lg:gap-2.5'} truncate`}>
                <Icon className="w-4 h-4 shrink-0" />
                <span className={`truncate hidden ${collapsed ? '' : 'lg:inline'}`}>{item.label}</span>
              </span>
              {item.badge && item.badge > 0 ? (
                <>
                  <span className={`ml-2 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-rose-500 text-white hidden ${collapsed ? '' : 'lg:inline-block'}`}>
                    {item.badge}
                  </span>
                  <span className={`absolute top-1.5 right-2 h-2 w-2 rounded-full bg-rose-500 ${collapsed ? '' : 'lg:hidden'}`} />
                </>
              ) : null}
            </a>
          );
        })}
      </nav>

      {/* Pinned Bottom User & Collapse/Logout */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            className="hidden lg:flex w-full items-center justify-center p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
        <div className={`flex items-center justify-center ${collapsed ? '' : 'lg:justify-between'} gap-2`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              title={`${user?.name} (${user?.role})`}
              className="h-8 w-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shrink-0"
            >
              {user?.name?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div className={`min-w-0 hidden ${collapsed ? '' : 'lg:block'}`}>
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user?.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user?.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className={`p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer hidden ${
              collapsed ? '' : 'lg:inline-flex'
            }`}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Tablet (768-1023px icon-only) & Desktop (>=1024px collapsible/fixed) Left Sidebar */}
      <aside
        className={`hidden md:block fixed inset-y-0 left-0 z-40 h-screen transition-all duration-200 md:w-20 ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        <SidebarInner />
      </aside>

      {/* Main Content Wrapper */}
      <div
        className={`min-h-screen flex flex-col min-w-0 transition-all duration-200 md:pl-20 ${
          collapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* Fixed / Sticky Top App Bar */}
        <header className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="h-14 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2">
            {/* Mobile (<768px): App Title */}
            <div className="flex items-center gap-2.5 md:hidden min-w-0 flex-1">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0">
                CK
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{currentPageTitle}</div>
                <div className="text-[11px] text-slate-500 truncate">{user?.organization_name}</div>
              </div>
            </div>

            {/* Tablet / Desktop: Search Input Button */}
            <div className="hidden md:flex items-center gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex items-center gap-2 w-full max-w-md px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-500 dark:text-slate-400 hover:border-indigo-400 transition text-left cursor-pointer"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1">Search clients, projects, follow-ups, reports...</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded">
                  Ctrl K
                </kbd>
              </button>
            </div>

            {/* Right Action Buttons (44x44 min touch targets, 8px+ gap) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search CRM"
                className="md:hidden touch-target flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggle}
                aria-label={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="hidden sm:flex touch-target items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              >
                {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                aria-label="Notifications"
                className="relative touch-target flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Offline / Read-Only Cache Banner */}
          {(isOffline || isReadOnlyCache) && (
            <div className="px-4 py-2 bg-amber-500 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                Offline — server unreachable. Showing session-cached data in read-only mode.
              </span>
            </div>
          )}

          {/* New Service Worker Version Banner */}
          {swUpdateReady && (
            <div className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold flex items-center justify-between gap-2">
              <span>New version available</span>
              <button
                type="button"
                onClick={applySwUpdate}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white text-indigo-700 font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 p-3 sm:p-4 lg:p-6 max-w-[1600px] w-full mx-auto pb-28 md:pb-6">
          <div className="mb-3 space-y-2.5">
            <PwaInstallBanner compact />
            <nav aria-label="Breadcrumb" className="hidden sm:flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <a
                href="/dashboard"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('dashboard');
                }}
                className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
              >
                <Home className="w-3.5 h-3.5" />
                <span className="font-medium">{user?.organization_name || 'ClientKhata'}</span>
              </a>
              {getBreadcrumbs(activePage, selectedClientId).map((crumb, idx, arr) => {
                const isLast = idx === arr.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {crumb.key && !isLast ? (
                      <a
                        href={buildPathForNav(crumb.key)}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(crumb.key!);
                        }}
                        className="hover:text-indigo-600 dark:hover:text-indigo-400 transition font-medium"
                      >
                        {crumb.label}
                      </a>
                    ) : (
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{crumb.label}</span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div key={activePage} className="animate-page-enter">
            {children}
          </div>
        </main>

        <footer className="hidden md:block px-4 lg:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-center text-xs text-slate-500 dark:text-slate-400">
          ClientKhata • Build by <span className="font-semibold text-slate-700 dark:text-slate-200">Maajanki Web Tech</span>
        </footer>
      </div>

      {/* Mobile Floating "+" Quick-Add FAB (<768px) */}
      <button
        type="button"
        onClick={() => {
          vibrate(10);
          setQuickMode('menu');
        }}
        aria-label="Quick Add"
        className="md:hidden fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 h-14 w-14 rounded-full bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white shadow-xl flex items-center justify-center transition cursor-pointer"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Mobile 5-Item Bottom Tab Bar (<768px) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {bottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              activePage === tab.key || (tab.key === 'clients' && activePage === 'client-profile');
            return (
              <a
                key={tab.key}
                href={buildPathForNav(tab.key)}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  vibrate(8);
                  onNavigate(tab.key);
                  setMoreOpen(false);
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{tab.label}</span>
              </a>
            );
          })}
          <button
            type="button"
            onClick={() => {
              vibrate(8);
              setMoreOpen(true);
            }}
            aria-label="More navigation options"
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition ${
              !isPrimaryTab || moreOpen
                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More Modules & Settings"
        subtitle={user?.organization_name || 'ClientKhata Workspace'}
      >
        <div className="space-y-5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Quick Access
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {moreFeatured.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.key;
                return (
                  <a
                    key={item.key}
                    href={buildPathForNav(item.key)}
                    onClick={(e) => {
                      e.preventDefault();
                      setMoreOpen(false);
                      onNavigate(item.key);
                    }}
                    className={`touch-target flex items-center gap-2.5 p-3 rounded-2xl border text-xs font-semibold ${
                      active
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/50 dark:border-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span className="truncate">{item.label}</span>
                  </a>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              All Modules
            </div>
            <div className="grid grid-cols-2 gap-2">
              {moreRemaining.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.key;
                return (
                  <a
                    key={item.key}
                    href={buildPathForNav(item.key)}
                    onClick={(e) => {
                      e.preventDefault();
                      setMoreOpen(false);
                      onNavigate(item.key);
                    }}
                    className={`touch-target flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium ${
                      active
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/50 dark:border-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                        {item.badge}
                      </span>
                    ) : null}
                  </a>
                );
              })}
            </div>
          </div>

          {/* Theme Preference & Account Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Appearance</span>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 text-xs">
                {(['system', 'light', 'dark'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreference(m)}
                    className={`px-2.5 py-1.5 rounded-lg capitalize cursor-pointer ${
                      preference === m
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                logout();
              }}
              className="touch-target w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Sign Out ({user?.name})
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Mobile Floating "+" Quick-Create Sheet */}
      <QuickCreateSheet
        mode={quickMode}
        onChangeMode={setQuickMode}
        onOpenNewClient={onQuickAddClient}
        onCreated={() => onDataCreated?.()}
      />

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-14 md:pt-20 px-3 sm:px-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-sheet-up">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-5 h-5 text-slate-400 shrink-0" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clients, projects, follow-ups, documents..."
                className="flex-1 bg-transparent outline-none text-base sm:text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="touch-target px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3 space-y-4">
              {!searchResults && (
                <p className="text-xs text-slate-500 text-center py-6">Start typing to search across your entire CRM...</p>
              )}
              {searchResults?.clients?.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1">
                    Clients
                  </div>
                  {searchResults.clients.map((c: any) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onNavigate('client-profile', c.id);
                        setSearchOpen(false);
                      }}
                      className="touch-target w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm cursor-pointer"
                    >
                      <span>
                        <span className="font-medium">{c.name}</span>{' '}
                        <span className="text-xs text-slate-500">{c.business_name || c.city}</span>
                      </span>
                      <span className="text-xs text-indigo-600">{c.code}</span>
                    </button>
                  ))}
                </div>
              )}
              {searchResults?.projects?.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1">
                    Projects
                  </div>
                  {searchResults.projects.map((p: any) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onNavigate('projects');
                        setSearchOpen(false);
                      }}
                      className="touch-target w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm cursor-pointer"
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="text-xs text-slate-500">{p.status}</span>
                    </button>
                  ))}
                </div>
              )}
              {searchResults?.followups?.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1">
                    Follow-ups
                  </div>
                  {searchResults.followups.map((f: any) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onNavigate('followups');
                        setSearchOpen(false);
                      }}
                      className="touch-target w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm cursor-pointer"
                    >
                      <span className="font-medium">{f.client_name}</span>
                      <span className="text-xs text-slate-500">{f.due_date}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
