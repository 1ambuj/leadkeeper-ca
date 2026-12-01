import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { AppSidebar } from './components/AppSidebar';
import {
  canAccessTab,
  homeTabForRole,
  normalizeTab,
  pageTitle,
} from './navigation/sidebarNav';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TodayScreen } from './components/TodayScreen';
import { LeadListScreen } from './components/LeadListScreen';
import { LeadDetailScreen } from './components/LeadDetailScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AuditLogScreen } from './components/AuditLogScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { UsersScreen } from './components/UsersScreen';
import { ServicesPricesScreen } from './components/ServicesPricesScreen';
import { EmailOutboxScreen } from './components/EmailOutboxScreen';
import { QuickAddLeadModal } from './components/QuickAddLeadModal';
import { CompleteFollowUpModal } from './components/CompleteFollowUpModal';
import { ScheduleFollowUpModal } from './components/ScheduleFollowUpModal';
import { LogConsultationModal } from './components/LogConsultationModal';
import { CloseArchiveModal } from './components/CloseArchiveModal';
import { NotificationsModal } from './components/NotificationsModal';
import { DataModelExplainerModal } from './components/DataModelExplainerModal';
import { FollowUp, Lead } from '@shared/types';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LoginScreen } from './components/LoginScreen';

const MainAppContent: React.FC = () => {
  const { visibleLeads, currentUser, followUps, authStatus } = useApp();

  const [currentTab, setCurrentTab] = useState<string>(() =>
    homeTabForRole(currentUser.role)
  );
  const [settingsInitialTab, setSettingsInitialTab] = useState<string | undefined>();
  const [leadsInitialTab, setLeadsInitialTab] = useState<string | undefined>();
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);

  // Modal states
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isExplainerOpen, setIsExplainerOpen] = useState(false);

  // Complete Follow-up Modal State
  const [completeModalState, setCompleteModalState] = useState<{
    isOpen: boolean;
    followUp: FollowUp | null;
    lead: Lead | null;
  }>({
    isOpen: false,
    followUp: null,
    lead: null,
  });

  // Schedule Follow-up Modal State
  const [scheduleModalState, setScheduleModalState] = useState<{
    isOpen: boolean;
    lead: Lead | null;
  }>({
    isOpen: false,
    lead: null,
  });

  // Log Consultation Modal State
  const [consultationModalState, setConsultationModalState] = useState<{
    isOpen: boolean;
    lead: Lead | null;
  }>({
    isOpen: false,
    lead: null,
  });

  // Close / Archive / Reopen Modal State
  const [closeArchiveModalState, setCloseArchiveModalState] = useState<{
    isOpen: boolean;
    lead: Lead | null;
    mode: 'close' | 'archive' | 'reopen';
  }>({
    isOpen: false,
    lead: null,
    mode: 'close',
  });

  const selectedLead = selectedLeadId ? visibleLeads.find((l) => l.id === selectedLeadId) || null : null;

  const isAdmin = currentUser.role === 'admin';

  // Home screen after login / role switch
  useEffect(() => {
    setSelectedLeadId(null);
    setCurrentTab(homeTabForRole(currentUser.role));
    setSettingsInitialTab(undefined);
    setDeepLinkHandled(false);
  }, [currentUser.id, currentUser.role]);

  // Email deep links: /?leadId=…&followUpId=…&action=complete|schedule|view
  useEffect(() => {
    if (authStatus !== 'authenticated' || deepLinkHandled) return;
    if (!visibleLeads.length && !followUps.length) return;

    const params = new URLSearchParams(window.location.search);
    const leadId = params.get('leadId');
    const followUpId = params.get('followUpId');
    const action = params.get('action') || 'view';
    if (!leadId && !followUpId) {
      setDeepLinkHandled(true);
      return;
    }

    const fu =
      (followUpId ? followUps.find((f) => f.id === followUpId) : undefined) ||
      (leadId
        ? followUps.find((f) => f.leadId === leadId && f.status === 'Pending')
        : undefined);
    const resolvedLeadId = leadId || fu?.leadId || null;
    const lead = resolvedLeadId
      ? visibleLeads.find((l) => l.id === resolvedLeadId) || null
      : null;

    if (resolvedLeadId) {
      setSelectedLeadId(resolvedLeadId);
      setCurrentTab('leads');
    }

    if (action === 'complete' && fu && lead) {
      setCompleteModalState({ isOpen: true, followUp: fu, lead });
    } else if (action === 'schedule' && lead) {
      setScheduleModalState({ isOpen: true, lead });
    }

    // Clean query so refresh does not re-open the modal forever.
    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState({}, '', url.pathname);
    setDeepLinkHandled(true);
  }, [authStatus, deepLinkHandled, visibleLeads, followUps]);

  // Block consultants from admin-only tabs (nav + deep tab state)
  useEffect(() => {
    if (!canAccessTab(currentUser.role, currentTab)) {
      setCurrentTab(homeTabForRole(currentUser.role));
    }
  }, [currentUser.role, currentTab]);

  const goToTab = (tab: string) => {
    if (tab === 'notification-settings') {
      setSettingsInitialTab('notifications');
      setCurrentTab('settings');
      return;
    }
    if (!canAccessTab(currentUser.role, tab)) {
      setCurrentTab(homeTabForRole(currentUser.role));
      return;
    }
    if (tab === 'settings') {
      setSettingsInitialTab(undefined);
    }
    setCurrentTab(normalizeTab(tab));
  };

  const sidebarTab = selectedLeadId ? 'leads' : normalizeTab(currentTab);
  const title = selectedLead
    ? selectedLead.companyName
    : pageTitle(currentTab, isAdmin);

  return (
    <SidebarProvider>
      <AppSidebar
        currentTab={sidebarTab}
        onSelect={(tab) => {
          setSelectedLeadId(null);
          goToTab(tab);
        }}
      />
      <SidebarInset className="min-h-svh bg-muted/30">
      <Header
        title={title}
        setCurrentTab={(tab) => {
          setSelectedLeadId(null);
          goToTab(tab);
        }}
        onSelectLeadId={setSelectedLeadId}
        onOpenQuickAdd={() => setIsQuickAddOpen(true)}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenExplainer={() => setIsExplainerOpen(true)}
      />

      {/* Main Container */}
      <main className="flex-1 w-full px-3 sm:px-6 py-5 sm:py-6">
        {selectedLeadId && selectedLead ? (
          <LeadDetailScreen
            leadId={selectedLeadId}
            onBack={() => setSelectedLeadId(null)}
            onOpenCompleteModal={(fu) =>
              setCompleteModalState({
                isOpen: true,
                followUp: fu,
                lead: selectedLead,
              })
            }
            onOpenScheduleModal={() =>
              setScheduleModalState({
                isOpen: true,
                lead: selectedLead,
              })
            }
            onOpenConsultationModal={() =>
              setConsultationModalState({
                isOpen: true,
                lead: selectedLead,
              })
            }
            onOpenCloseArchiveModal={(mode) =>
              setCloseArchiveModalState({
                isOpen: true,
                lead: selectedLead,
                mode,
              })
            }
          />
        ) : currentTab === 'today' ? (
          <TodayScreen
            onSelectLead={(id) => setSelectedLeadId(id)}
            onOpenCompleteModal={(fu, ld) =>
              setCompleteModalState({
                isOpen: true,
                followUp: fu,
                lead: ld,
              })
            }
            onOpenScheduleModal={(ld) =>
              setScheduleModalState({
                isOpen: true,
                lead: ld,
              })
            }
          />
        ) : currentTab === 'leads' ? (
          <LeadListScreen
            key={leadsInitialTab || 'leads'}
            initialTab={leadsInitialTab}
            onSelectLead={(id) => setSelectedLeadId(id)}
            onOpenQuickAdd={() => setIsQuickAddOpen(true)}
            onOpenCompleteModal={(fu, ld) =>
              setCompleteModalState({
                isOpen: true,
                followUp: fu,
                lead: ld,
              })
            }
            onOpenScheduleModal={(ld) =>
              setScheduleModalState({
                isOpen: true,
                lead: ld,
              })
            }
          />
        ) : currentTab === 'dashboard' ? (
          <AdminDashboard
            onSelectLead={(id) => setSelectedLeadId(id)}
            onOpenScheduleModal={(id) => {
              const ld = visibleLeads.find((l) => l.id === id);
              if (ld) setScheduleModalState({ isOpen: true, lead: ld });
            }}
            onOpenLeadsTab={(tab) => {
              setLeadsInitialTab(tab);
              setSelectedLeadId(null);
              setCurrentTab('leads');
            }}
            onOpenSettingsTargets={() => {
              setSettingsInitialTab('targets');
              setCurrentTab('settings');
            }}
          />
        ) : currentTab === 'users' && isAdmin ? (
          <UsersScreen />
        ) : currentTab === 'services' && isAdmin ? (
          <ServicesPricesScreen />
        ) : currentTab === 'outbox' && isAdmin ? (
          <EmailOutboxScreen />
        ) : currentTab === 'settings' || currentTab === 'notification-settings' ? (
          <SettingsScreen
            key={currentUser.id}
            initialTab={
              currentTab === 'notification-settings'
                ? 'notifications'
                : settingsInitialTab
            }
          />
        ) : currentTab === 'audit' && isAdmin ? (
          <AuditLogScreen onSelectLead={(id) => setSelectedLeadId(id)} />
        ) : (
          <TodayScreen
            onSelectLead={(id) => setSelectedLeadId(id)}
            onOpenCompleteModal={(fu, ld) =>
              setCompleteModalState({
                isOpen: true,
                followUp: fu,
                lead: ld,
              })
            }
            onOpenScheduleModal={(ld) =>
              setScheduleModalState({
                isOpen: true,
                lead: ld,
              })
            }
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t bg-background px-4 py-3 text-center text-xs text-muted-foreground">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
          <span>SSA Pre-Sales Tracker — SSA &amp; Associates Chartered Accountants</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsExplainerOpen(true)}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Data model and rules
            </button>
            <span>Governance rules guide</span>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      <QuickAddLeadModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onSelectLead={(id) => setSelectedLeadId(id)}
      />

      <CompleteFollowUpModal
        isOpen={completeModalState.isOpen}
        onClose={() =>
          setCompleteModalState({ isOpen: false, followUp: null, lead: null })
        }
        followUp={completeModalState.followUp}
        lead={completeModalState.lead}
      />

      <ScheduleFollowUpModal
        isOpen={scheduleModalState.isOpen}
        onClose={() => setScheduleModalState({ isOpen: false, lead: null })}
        lead={scheduleModalState.lead}
      />

      <LogConsultationModal
        isOpen={consultationModalState.isOpen}
        onClose={() => setConsultationModalState({ isOpen: false, lead: null })}
        lead={consultationModalState.lead}
      />

      <CloseArchiveModal
        isOpen={closeArchiveModalState.isOpen}
        onClose={() => setCloseArchiveModalState({ isOpen: false, lead: null, mode: 'close' })}
        lead={closeArchiveModalState.lead}
        mode={closeArchiveModalState.mode}
      />

      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        onSelectLead={(id) => setSelectedLeadId(id)}
        onOpenToday={() => {
          setSelectedLeadId(null);
          goToTab('today');
        }}
      />

      <DataModelExplainerModal
        isOpen={isExplainerOpen}
        onClose={() => setIsExplainerOpen(false)}
      />
      </SidebarInset>
    </SidebarProvider>
  );
};

const AuthGate: React.FC = () => {
  const { authStatus } = useApp();

  if (authStatus === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        Checking session…
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return <LoginScreen />;
  }

  return <MainAppContent />;
};

export default function App() {
  return (
    <AppProvider>
      <TooltipProvider>
        <AuthGate />
      </TooltipProvider>
    </AppProvider>
  );
}
