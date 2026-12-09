import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { FeedbackProvider } from './context/FeedbackContext';
import { MetadataProvider } from './context/MetadataContext';
import { Layout, type NavKey } from './components/Layout';
import { ClientFormModal } from './components/ClientFormModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, type AuthViewMode } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsPage } from './pages/ClientsPage';
import { ClientProfilePage } from './pages/ClientProfilePage';
import { LeadsPage } from './pages/LeadsPage';
import { CalendarPage } from './pages/CalendarPage';
import { TasksPage } from './pages/TasksPage';
import { FollowupsPage } from './pages/FollowupsPage';
import { MeetingsPage } from './pages/MeetingsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { CompletedProjectsPage } from './pages/CompletedProjectsPage';
import { ReportsPortfolioPage } from './pages/ReportsPortfolioPage';
import { WhatsAppPage } from './pages/WhatsAppPage';
import { EmailPage } from './pages/EmailPage';
import { TicketsPage } from './pages/TicketsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ServicesPage } from './pages/ServicesPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { AnalyticsPage, NotificationsPage, SettingsPage, TeamPage } from './pages/AdminPages';
import {
  ROUTE_DEFS,
  buildPathForNav,
  getAuthModeFromPath,
  parseNavFromPath,
} from './lib/routes';
import type { Client } from './types';

function AppContent() {
  const { user, loading } = useAuth();
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/dashboard'
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [notificationVersion, setNotificationVersion] = useState(0);

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [waTarget, setWaTarget] = useState<any>(null);

  const syncFromLocation = useCallback(() => {
    setPathname(window.location.pathname || '/dashboard');
  }, []);

  useEffect(() => {
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [syncFromLocation]);

  const navigateUrl = useCallback((url: string, replace = false) => {
    if (typeof window === 'undefined') return;
    if (replace) {
      window.history.replaceState({}, '', url);
    } else if (window.location.pathname + window.location.search !== url) {
      window.history.pushState({}, '', url);
    }
    const cleanPath = url.split('?')[0] || '/';
    setPathname(cleanPath);
  }, []);

  const { page: activePage, clientId: selectedClientId } = parseNavFromPath(pathname);
  const authMode: AuthViewMode = getAuthModeFromPath(pathname) || 'login';

  // Normalize URL when logged in vs auth routes
  useEffect(() => {
    if (loading) return;
    if (user) {
      if (pathname === '/' || getAuthModeFromPath(pathname) !== null) {
        navigateUrl('/dashboard', true);
      }
    }
  }, [user, loading, pathname, navigateUrl]);

  // Dynamic browser page title
  useEffect(() => {
    if (!user) {
      if (pathname === '/' || pathname === '') {
        document.title = 'ClientKhata — Local-First Mobile CRM & Accounting';
        return;
      }
      const authTitleMap: Record<AuthViewMode, string> = {
        login: 'Sign In',
        register: 'Create Organization Account',
        forgot: 'Forgot Password',
        reset: 'Reset Password',
      };
      document.title = `${authTitleMap[authMode]} — ClientKhata CRM`;
      return;
    }
    const pageTitle = ROUTE_DEFS[activePage]?.title || 'Dashboard';
    const orgLabel = user.organization_name ? `${user.organization_name} — ` : '';
    document.title = `${pageTitle} | ${orgLabel}ClientKhata CRM`;
  }, [user, activePage, authMode, pathname]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading ClientKhata...
      </div>
    );
  }

  if (!user) {
    if (pathname === '/' || pathname === '') {
      return <LandingPage onNavigate={(path) => navigateUrl(path)} />;
    }
    return <LoginPage mode={authMode} onNavigate={(path) => navigateUrl(path)} />;
  }

  const navigate = (page: NavKey, clientId?: number) => {
    const targetPath = buildPathForNav(page, clientId);
    navigateUrl(targetPath);
  };

  const navigatePath = (path: string) => {
    navigateUrl(path);
  };

  const openAddClient = () => {
    setEditingClient(null);
    setClientModalOpen(true);
  };

  const openEditClient = (client: Client) => {
    setEditingClient(client);
    setClientModalOpen(true);
  };

  const openWhatsApp = (target: any) => {
    setWaTarget({
      clientId: target?.id || target?.client_id || null,
      clientName: target?.name || target?.client_name || target?.person_name || 'Client',
      companyName: target?.business_name || '',
      serviceName: target?.service_required || '',
      followUpDate: target?.next_followup_date || target?.due_date || '',
      pendingAmount: target?.pendingAmount || target?.total_due || 0,
      whatsappNumber: target?.whatsapp || target?.phone || '',
    });
  };

  return (
    <Layout
      activePage={activePage}
      selectedClientId={selectedClientId}
      notificationVersion={notificationVersion}
      onNavigate={navigate}
      onQuickAddClient={openAddClient}
      onDataCreated={() => setRefreshKey((k) => k + 1)}
    >
      {activePage === 'dashboard' && (
        <DashboardPage onNavigate={navigate} onQuickAddClient={openAddClient} onOpenWhatsApp={openWhatsApp} />
      )}
      {activePage === 'clients' && (
        <ClientsPage
          onOpenProfile={(id) => navigate('client-profile', id)}
          onAddClient={openAddClient}
          onEditClient={openEditClient}
          onOpenWhatsApp={openWhatsApp}
          refreshKey={refreshKey}
        />
      )}
      {activePage === 'client-profile' && selectedClientId !== null && (
        <ClientProfilePage
          clientId={selectedClientId}
          onBack={() => navigate('clients')}
          onEdit={openEditClient}
          onOpenWhatsApp={openWhatsApp}
          refreshKey={refreshKey}
        />
      )}
      {activePage === 'leads' && (
        <LeadsPage
          onOpenProfile={(id) => navigate('client-profile', id)}
          onAddLead={openAddClient}
          onEditLead={openEditClient}
          onOpenWhatsApp={openWhatsApp}
          refreshKey={refreshKey}
        />
      )}
      {activePage === 'calendar' && <CalendarPage onNavigate={navigate} />}
      {activePage === 'tasks' && <TasksPage />}
      {activePage === 'followups' && <FollowupsPage onOpenWhatsApp={openWhatsApp} />}
      {activePage === 'meetings' && <MeetingsPage onOpenWhatsApp={openWhatsApp} />}
      {activePage === 'projects' && <ProjectsPage />}
      {activePage === 'completed-projects' && <CompletedProjectsPage onOpenWhatsApp={openWhatsApp} />}
      {activePage === 'reports' && <ReportsPortfolioPage />}
      {activePage === 'whatsapp' && (
        <WhatsAppPage
          onOpenQuickSend={() =>
            openWhatsApp({
              client_name: 'Client',
              whatsapp_number: '',
            })
          }
        />
      )}
      {activePage === 'email' && <EmailPage onNavigate={navigate} />}
      {activePage === 'tickets' && <TicketsPage />}
      {activePage === 'payments' && <PaymentsPage onOpenWhatsApp={openWhatsApp} />}
      {activePage === 'services' && <ServicesPage />}
      {activePage === 'invoices' && <InvoicesPage onOpenWhatsApp={openWhatsApp} />}
      {activePage === 'documents' && <DocumentsPage />}
      {activePage === 'workflows' && <WorkflowsPage />}
      {activePage === 'team' && <TeamPage />}
      {activePage === 'analytics' && <AnalyticsPage />}
      {activePage === 'notifications' && (
        <NotificationsPage
          onUpdated={() => setNotificationVersion((v) => v + 1)}
          onNavigate={navigatePath}
        />
      )}
      {activePage === 'settings' && <SettingsPage />}

      <ClientFormModal
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        initialClient={editingClient}
        onSaved={() => setRefreshKey((k) => k + 1)}
      />

      <WhatsAppModal
        open={Boolean(waTarget)}
        onClose={() => setWaTarget(null)}
        clientId={waTarget?.clientId}
        clientName={waTarget?.clientName || ''}
        companyName={waTarget?.companyName}
        serviceName={waTarget?.serviceName}
        pendingAmount={waTarget?.pendingAmount}
        followUpDate={waTarget?.followUpDate}
        whatsappNumber={waTarget?.whatsappNumber || ''}
        onSent={() => setRefreshKey((k) => k + 1)}
      />
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <FeedbackProvider>
        <AuthProvider>
          <MetadataProvider>
            <AppContent />
          </MetadataProvider>
        </AuthProvider>
      </FeedbackProvider>
    </ThemeProvider>
  );
}
