import type { NavKey } from '../components/Layout';
import type { AuthViewMode } from '../pages/LoginPage';

export interface RouteMeta {
  key: NavKey;
  path: string;
  title: string;
  parentKey?: NavKey;
}

export const ROUTE_DEFS: Record<NavKey, RouteMeta> = {
  dashboard: { key: 'dashboard', path: '/dashboard', title: 'Dashboard' },
  clients: { key: 'clients', path: '/clients', title: 'All Clients' },
  'client-profile': { key: 'client-profile', path: '/clients', title: 'Client Profile', parentKey: 'clients' },
  leads: { key: 'leads', path: '/leads', title: 'Leads & Pipeline' },
  calendar: { key: 'calendar', path: '/calendar', title: 'Calendar' },
  tasks: { key: 'tasks', path: '/tasks', title: 'Tasks' },
  followups: { key: 'followups', path: '/followups', title: 'Follow-ups' },
  meetings: { key: 'meetings', path: '/meetings', title: 'Meetings & Visits' },
  projects: { key: 'projects', path: '/projects', title: 'Projects' },
  'completed-projects': { key: 'completed-projects', path: '/completed-projects', title: 'Completed Projects', parentKey: 'projects' },
  reports: { key: 'reports', path: '/reports', title: 'Reports & Portfolio' },
  whatsapp: { key: 'whatsapp', path: '/whatsapp', title: 'WhatsApp Communication' },
  email: { key: 'email', path: '/email', title: 'Email & Templates' },
  tickets: { key: 'tickets', path: '/tickets', title: 'Tickets & Issues' },
  payments: { key: 'payments', path: '/payments', title: 'Payments & Revenue' },
  invoices: { key: 'invoices', path: '/invoices', title: 'Quotations & Invoices' },
  services: { key: 'services', path: '/services', title: 'Services Catalog' },
  documents: { key: 'documents', path: '/documents', title: 'Documents' },
  workflows: { key: 'workflows', path: '/workflows', title: 'Workflows & Lead Form' },
  team: { key: 'team', path: '/team', title: 'Team Management' },
  analytics: { key: 'analytics', path: '/analytics', title: 'Analytics & Reports' },
  notifications: { key: 'notifications', path: '/notifications', title: 'Notifications & Reminders' },
  settings: { key: 'settings', path: '/settings', title: 'Settings' },
};

export function getAuthModeFromPath(pathname: string): AuthViewMode | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/login') return 'login';
  if (clean === '/register' || clean === '/signup') return 'register';
  if (clean === '/forgot-password') return 'forgot';
  if (clean === '/reset-password') return 'reset';
  return null;
}

export function buildPathForNav(page: NavKey, clientId?: number | null): string {
  if (page === 'client-profile' && clientId) {
    return `/clients/${clientId}`;
  }
  return ROUTE_DEFS[page]?.path || '/dashboard';
}

export function parseNavFromPath(pathname: string): { page: NavKey; clientId: number | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/login' || clean === '/register' || clean === '/signup' || clean === '/forgot-password' || clean === '/reset-password') {
    return { page: 'dashboard', clientId: null };
  }

  const clientMatch = clean.match(/^\/clients\/(\d+)$/);
  if (clientMatch) {
    return { page: 'client-profile', clientId: Number(clientMatch[1]) };
  }

  for (const def of Object.values(ROUTE_DEFS)) {
    if (def.key !== 'client-profile' && def.path === clean) {
      return { page: def.key, clientId: null };
    }
  }

  return { page: 'dashboard', clientId: null };
}

export function getBreadcrumbs(page: NavKey, clientId?: number | null): Array<{ label: string; key?: NavKey }> {
  const crumbs: Array<{ label: string; key?: NavKey }> = [{ label: 'Dashboard', key: 'dashboard' }];
  if (page === 'dashboard') return crumbs;

  const def = ROUTE_DEFS[page];
  if (def?.parentKey && def.parentKey !== 'dashboard') {
    const parent = ROUTE_DEFS[def.parentKey];
    if (parent) crumbs.push({ label: parent.title, key: parent.key });
  }

  if (page === 'client-profile') {
    crumbs.push({ label: clientId ? `Client #${clientId}` : 'Client Profile' });
  } else if (def) {
    crumbs.push({ label: def.title });
  }

  return crumbs;
}
