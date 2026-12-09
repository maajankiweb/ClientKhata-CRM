import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { MetadataProvider } from './context/MetadataContext';
import { Layout, type NavKey } from './components/Layout';
import { ClientFormModal } from './components/ClientFormModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { LoginPage } from './pages/LoginPage';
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
import type { Client } from './types';

function AppContent() {
  const { user, loading } = useAuth();
  const [activePage, setActivePage] = useState<NavKey>('dashboard');
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [waTarget, setWaTarget] = useState<any>(null);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading ClientKhata...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const navigate = (page: NavKey, clientId?: number) => {
    if (clientId !== undefined) setSelectedClientId(clientId);
    setActivePage(page);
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
    <Layout activePage={activePage} onNavigate={navigate} onQuickAddClient={openAddClient}>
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
      {activePage === 'notifications' && <NotificationsPage />}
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
      <AuthProvider>
        <MetadataProvider>
          <AppContent />
        </MetadataProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
