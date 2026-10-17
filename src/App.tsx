import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { TodayScreen } from './components/TodayScreen';
import { LeadListScreen } from './components/LeadListScreen';
import { LeadDetailScreen } from './components/LeadDetailScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AuditLogScreen } from './components/AuditLogScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { UsersScreen } from './components/UsersScreen';
import { QuickAddLeadModal } from './components/QuickAddLeadModal';
import { CompleteFollowUpModal } from './components/CompleteFollowUpModal';
import { ScheduleFollowUpModal } from './components/ScheduleFollowUpModal';
import { LogConsultationModal } from './components/LogConsultationModal';
import { CloseArchiveModal } from './components/CloseArchiveModal';
import { NotificationsModal } from './components/NotificationsModal';
import { DataModelExplainerModal } from './components/DataModelExplainerModal';
import { FollowUp, Lead } from './types';
import { TooltipProvider } from '@/components/ui/tooltip';

const MainAppContent: React.FC = () => {
  const { leads } = useApp();

  const [currentTab, setCurrentTab] = useState<string>('today');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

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

  const selectedLead = selectedLeadId ? leads.find((l) => l.id === selectedLeadId) || null : null;

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 font-sans text-foreground antialiased">
      {/* Top Fixed Header with simulated time and role switcher */}
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onSelectLeadId={setSelectedLeadId}
        onOpenQuickAdd={() => setIsQuickAddOpen(true)}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenExplainer={() => setIsExplainerOpen(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-3 sm:px-6 py-5 sm:py-6">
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
              const ld = leads.find((l) => l.id === id);
              if (ld) setScheduleModalState({ isOpen: true, lead: ld });
            }}
          />
        ) : currentTab === 'users' ? (
          <UsersScreen />
        ) : currentTab === 'settings' ? (
          <SettingsScreen />
        ) : (
          <AuditLogScreen onSelectLead={(id) => setSelectedLeadId(id)} />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t bg-background px-4 py-3 text-center text-xs text-muted-foreground">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
          <span>SSA Pre-Sales Tracker · SSA &amp; Associates Chartered Accountants</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsExplainerOpen(true)}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Data model and rules
            </button>
            <span>Rules GR-01 to GR-08</span>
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
      />

      <DataModelExplainerModal
        isOpen={isExplainerOpen}
        onClose={() => setIsExplainerOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <TooltipProvider>
        <MainAppContent />
      </TooltipProvider>
    </AppProvider>
  );
}
