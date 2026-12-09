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
  Menu,
  X,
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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../lib/api';
import { buildPathForNav, getBreadcrumbs } from '../lib/routes';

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
  children: React.ReactNode;
}

export function Layout({
  activePage,
  selectedClientId,
  notificationVersion = 0,
  onNavigate,
  onQuickAddClient,
  children,
}: LayoutProps) {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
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

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => {
    const isCompact = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
        {/* Pinned Logo / Brand */}
        <div className={`flex items-center ${isCompact ? 'justify-center px-2' : 'justify-between px-4'} py-4 border-b border-slate-200 dark:border-slate-800 shrink-0`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0">
              CK
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">ClientKhata</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user?.agency_name || 'Agency Workspace'}
                </div>
              </div>
            )}
          </div>
          {!isMobile && !isCompact && (
            <button
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar"
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Add CTA */}
        <div className="p-3 shrink-0">
          <button
            onClick={onQuickAddClient}
            title="New Client / Lead"
            className={`w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2.5 ${isCompact ? 'px-2' : 'px-3'} shadow-sm transition cursor-pointer`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!isCompact && <span className="truncate">New Client / Lead</span>}
          </button>
        </div>

        {/* Scrollable Nav Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              activePage === item.key || (activePage === 'client-profile' && item.key === 'clients');
            const href = buildPathForNav(item.key);
            return (
              <a
                key={item.key}
                href={href}
                title={isCompact ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
                  e.preventDefault();
                  onNavigate(item.key);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center ${isCompact ? 'justify-center px-2' : 'justify-between px-3'} py-2 rounded-lg text-[13px] font-medium transition cursor-pointer relative ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className={`flex items-center ${isCompact ? 'justify-center' : 'gap-2.5'} truncate`}>
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </span>
                {!isCompact && item.badge && item.badge > 0 ? (
                  <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-rose-500 text-white">
                    {item.badge}
                  </span>
                ) : null}
                {isCompact && item.badge && item.badge > 0 ? (
                  <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-rose-500" />
                ) : null}
              </a>
            );
          })}
        </nav>

        {/* Pinned Bottom User & Collapse/Logout */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
          {!isMobile && isCompact && (
            <button
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="w-full flex items-center justify-center p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'justify-between'} gap-2`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                title={isCompact ? `${user?.name} (${user?.role})` : undefined}
                className="h-8 w-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shrink-0"
              >
                {user?.name?.charAt(0).toUpperCase() || 'A'}
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user?.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user?.role}</div>
                </div>
              )}
            </div>
            {!isCompact && (
              <button
                onClick={logout}
                title="Sign out"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Fixed Desktop Sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-40 h-screen transition-all duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <SidebarContent isMobile />
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className={`min-h-screen flex flex-col min-w-0 transition-all duration-200 ${collapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 w-full max-w-md px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm text-slate-500 dark:text-slate-400 hover:border-indigo-400 transition text-left cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">Search clients, projects, follow-ups, reports...</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggle}
              title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => onNavigate('notifications')}
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <a
              href="/dashboard"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('dashboard');
              }}
              className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="font-medium">{user?.agency_name || 'ClientKhata'}</span>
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
          {children}
        </main>
        <footer className="px-4 lg:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-center text-xs text-slate-500 dark:text-slate-400">
          ClientKhata • Build by <span className="font-semibold text-slate-700 dark:text-slate-200">Maajanki Web Tech</span>
        </footer>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-5 h-5 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type to search clients, projects, follow-ups, documents..."
                className="flex-1 bg-transparent outline-none text-sm text-slate-900 dark:text-white"
              />
              <button
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                ESC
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
                      onClick={() => {
                        onNavigate('client-profile', c.id);
                        setSearchOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm"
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
                      onClick={() => {
                        onNavigate('projects');
                        setSearchOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm"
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
                      onClick={() => {
                        onNavigate('followups');
                        setSearchOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-sm"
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
