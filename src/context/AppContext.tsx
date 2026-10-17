import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode, useCallback } from 'react';
import {
  User,
  Lead,
  FollowUp,
  Note,
  Notification,
  ActivityLog,
  Priority,
  LeadStatus,
  LeadSource,
  FollowUpType,
  FollowUpOutcome,
  ClosedReason,
  AppSettings,
} from '../types';
import { APP_CONFIG, DEFAULT_APP_SETTINGS, SYSTEM_USER } from '../config/appConfig';
import {
  leadService,
  followUpService,
  noteService,
  notificationService,
  activityLogService,
  consultationService,
  userService,
  settingsService,
} from '../services';
import {
  canCreateLead,
  canCompleteFollowUp,
  canSnoozeFollowUp,
  canCloseLead,
  canArchiveLead,
  canReopenLead,
  isLeadStale as domainIsLeadStale,
  checkNoNextStep as domainCheckNoNextStep,
  checkDuplicates as domainCheckDuplicates,
  nextStatusAfterOutcome,
  nextStatusAfterConsultation,
  calculateNoAnswerRetry,
  preserveLeadOwnershipOnReassign,
  evaluateRemindersAndEscalations,
} from '../domain';
import { toUTCISOString } from '../utils/dateUtils';

interface AddLeadParams {
  companyName: string;
  contactPerson: string;
  mobile: string;
  email?: string;
  pan?: string;
  city: string;
  source: LeadSource;
  referredBy?: string;
  services: string[];
  priority: Priority;
  ownerId?: string;
  followUpDate: string;
  followUpTime?: string;
  followUpType: FollowUpType;
  followUpPurpose: string;
  followUpAssigneeId?: string;
  duplicateOverrideReason?: string;
}

interface CompleteFollowUpParams {
  followUpId: string;
  outcome: FollowUpOutcome;
  outcomeNote: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  nextFollowUpType?: FollowUpType;
  nextFollowUpPurpose?: string;
  nextFollowUpAssigneeId?: string;
  closedReason?: ClosedReason;
  closedNote?: string;
  archiveRevisitDate?: string;
  archiveReason?: string;
}

interface AppContextType {
  users: User[];
  currentUser: User;
  setCurrentUser: (user: User) => void;
  simulatedDate: string; // YYYY-MM-DD
  setSimulatedDate: (date: string) => void;
  advanceSimulatedDays: (days: number) => void;
  resetSimulatedDate: () => void;
  resetAllData: () => void;

  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => Promise<AppSettings>;
  resetSettings: () => Promise<AppSettings>;

  leads: Lead[];
  followUps: FollowUp[];
  notes: Note[];
  notifications: Notification[];
  activityLogs: ActivityLog[];

  // Lead queries
  getLeadPendingFollowUp: (leadId: string) => FollowUp | undefined;
  getLeadFollowUps: (leadId: string) => FollowUp[];
  getLeadNotes: (leadId: string) => Note[];
  getLeadActivities: (leadId: string) => ActivityLog[];
  isLeadStale: (lead: Lead) => boolean;
  findDuplicates: (mobile: string, email?: string, pan?: string, excludeLeadId?: string) => Lead[];

  // Actions
  addLead: (params: AddLeadParams) => { success: boolean; leadId?: string; error?: string };
  addNote: (leadId: string, content: string) => void;
  completeFollowUp: (params: CompleteFollowUpParams) => Promise<{ success: boolean; error?: string }>;
  scheduleFollowUp: (
    leadId: string,
    dueDate: string,
    purpose: string,
    type: FollowUpType,
    assignedToId: string,
    snoozeReason?: string
  ) => { success: boolean; error?: string };
  snoozeFollowUp: (followUpId: string, daysToAdd: number, reason?: string) => { success: boolean; error?: string };
  reassignFollowUp: (followUpId: string, newAssigneeId: string) => void;
  logConsultation: (
    leadId: string,
    mode: 'Call' | 'Meeting' | 'Video',
    attendees: string,
    requirements: string,
    docs: string,
    notes: string,
    nextStepOutcome?: FollowUpOutcome,
    nextDate?: string,
    nextPurpose?: string
  ) => void;
  closeLead: (leadId: string, reason: ClosedReason, note?: string) => void;
  archiveLead: (leadId: string, revisitDate: string, reason: string) => void;
  reopenLead: (leadId: string, reason: string, followUpDate: string, followUpPurpose: string) => void;
  updateLeadPriority: (leadId: string, priority: Priority) => void;

  // Owner change & bulk reassign
  changeLeadOwner: (
    leadId: string,
    newOwnerId: string,
    reason: string,
    movePendingFollowUps?: boolean
  ) => Promise<{ success: boolean; error?: string }>;
  bulkReassignLeads: (
    leadIds: string[],
    newOwnerId: string,
    movePendingFollowUps?: boolean
  ) => Promise<{ success: boolean; error?: string }>;

  // User management (Admin only)
  addUser: (userData: Omit<User, 'id' | 'avatarColor'>) => Promise<User>;
  updateUser: (userId: string, updates: Partial<User>) => Promise<{ success: boolean; error?: string }>;
  deactivateUser: (userId: string, reassignToUserId?: string) => Promise<{ success: boolean; error?: string }>;
  setUserOnLeave: (
    userId: string,
    fromDate: string,
    toDate: string,
    backupUserId: string
  ) => Promise<{ success: boolean; error?: string }>;
  cancelUserLeave: (userId: string) => Promise<void>;

  // Notifications
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  clearNotification: (id: string) => void;

  // Stats
  overdueCount: number;
  dueTodayCount: number;
  noNextStepCount: number;
  staleCount: number;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const SIM_DATE_KEY = 'ssa_sim_date_v2';

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUserId, setCurrentUserIdState] = useState<string>('u1');
  const [simulatedDate, setSimulatedDateState] = useState<string>(() => {
    return localStorage.getItem(SIM_DATE_KEY) || APP_CONFIG.defaultSimulatedDate;
  });

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  // Initial load from service layer
  useEffect(() => {
    async function loadData() {
      const [uList, uId, lList, fList, nList, notifList, actList, appSett] = await Promise.all([
        userService.getUsers(),
        userService.getCurrentUserId(),
        leadService.getLeads(),
        followUpService.getFollowUps(),
        noteService.getNotes(),
        notificationService.getNotifications(),
        activityLogService.getActivityLogs(),
        settingsService.getSettings(),
      ]);

      setUsers(uList);
      setCurrentUserIdState(uId);
      setLeads(lList);
      setFollowUps(fList);
      setNotes(nList);
      setNotifications(notifList);
      setActivityLogs(actList);
      setSettings(appSett);
    }
    loadData();
  }, []);

  const currentUser = useMemo(() => {
    return users.find((u) => u.id === currentUserId) || users[0] || {
      id: 'u1',
      name: 'Mr. S. Sharma',
      shortName: 'Mr. Sharma',
      email: 'sharma.partner@ssaca.in',
      mobile: '9811122334',
      role: 'admin',
      designation: 'Senior Partner / Admin',
      active: true,
      avatarColor: 'bg-slate-800 text-amber-300',
    };
  }, [users, currentUserId]);

  const setCurrentUser = useCallback((u: User) => {
    setCurrentUserIdState(u.id);
    userService.setCurrentUserId(u.id);
  }, []);

  // Helper for adding activity log via service
  const logActivity = useCallback(
    async (
      leadId: string,
      leadName: string,
      action: string,
      details: string,
      oldValue?: string,
      newValue?: string,
      overrideUserId?: string,
      overrideUserName?: string
    ) => {
      const newLog = await activityLogService.createActivityLog({
        id: crypto.randomUUID(),
        leadId,
        leadName,
        userId: overrideUserId || currentUser.id,
        userName: overrideUserName || currentUser.name,
        action,
        details,
        oldValue,
        newValue,
      });
      setActivityLogs((prev) => [newLog, ...prev]);
    },
    [currentUser]
  );

  // Settings update with audit logging (Requirement: Every change is written to audit log with old and new value)
  const updateSettings = useCallback(
    async (updates: Partial<AppSettings>): Promise<AppSettings> => {
      const oldSettings = settings;
      const updated = await settingsService.updateSettings(updates);
      setSettings(updated);

      const modifiedKeys = Object.keys(updates);
      await logActivity(
        'system-settings',
        'System Configuration',
        'Settings Updated',
        `Admin updated system configuration sections: ${modifiedKeys.join(', ')}`,
        JSON.stringify(oldSettings),
        JSON.stringify(updated)
      );

      return updated;
    },
    [settings, logActivity]
  );

  const resetSettings = useCallback(async (): Promise<AppSettings> => {
    const oldSettings = settings;
    const reset = await settingsService.resetSettings();
    setSettings(reset);

    await logActivity(
      'system-settings',
      'System Configuration',
      'Settings Reset',
      'Admin reset system settings to firm factory defaults.',
      JSON.stringify(oldSettings),
      JSON.stringify(reset)
    );

    return reset;
  }, [settings, logActivity]);

  // Helper for finding duplicate leads (delegated to domain)
  const findDuplicates = useCallback(
    (mobile: string, email?: string, pan?: string, excludeLeadId?: string): Lead[] => {
      return domainCheckDuplicates(leads, mobile, email, pan, excludeLeadId);
    },
    [leads]
  );

  // Helper to check if a lead is stale (delegated to domain with dynamic settings)
  const isLeadStale = useCallback(
    (lead: Lead): boolean => {
      return domainIsLeadStale(lead, simulatedDate, settings.staleLimits);
    },
    [simulatedDate, settings.staleLimits]
  );

  // Lead query helpers
  const getLeadPendingFollowUp = useCallback(
    (leadId: string): FollowUp | undefined => {
      return followUps.find((f) => f.leadId === leadId && f.status === 'Pending');
    },
    [followUps]
  );

  const getLeadFollowUps = useCallback(
    (leadId: string): FollowUp[] => {
      return followUps
        .filter((f) => f.leadId === leadId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },
    [followUps]
  );

  const getLeadNotes = useCallback(
    (leadId: string): Note[] => {
      return notes
        .filter((n) => n.leadId === leadId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },
    [notes]
  );

  const getLeadActivities = useCallback(
    (leadId: string): ActivityLog[] => {
      return activityLogs
        .filter((a) => a.leadId === leadId)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    },
    [activityLogs]
  );

  // -------------------------------------------------------------
  // TIME SIMULATION & REMINDER ENGINE (Domain-delegated)
  // -------------------------------------------------------------
  const runReminderEngine = useCallback(
    async (targetSimDate: string) => {
      // 1. Run domain evaluation with dynamic settings and idempotency
      const result = evaluateRemindersAndEscalations(
        followUps,
        leads,
        targetSimDate,
        users,
        settings,
        notifications,
        settings.reminderTimes?.defaultFollowUpTime || '18:00'
      );

      let updatedLeads = [...leads];
      let updatedFollowUps = [...followUps];

      // Handle any reactivated archived leads (Bug 2 & 5)
      if (result.reopenedLeadIds.length > 0) {
        for (const leadId of result.reopenedLeadIds) {
          const lIndex = updatedLeads.findIndex((l) => l.id === leadId);
          if (lIndex !== -1) {
            const currentL = updatedLeads[lIndex];
            const restoredStatus = result.reopenedLeadStatuses[leadId] || currentL.previousStatus || 'New';
            const updatedL = await leadService.updateLead(leadId, {
              status: restoredStatus,
              previousStatus: undefined,
              archiveRevisitDate: undefined,
              archiveReason: undefined,
              lastActivityAt: toUTCISOString(),
            });
            updatedLeads[lIndex] = updatedL;

            // Auto-schedule follow-up for owner created by dedicated SYSTEM_USER (Bug 2)
            const newFu = await followUpService.createFollowUp({
              id: crypto.randomUUID(),
              leadId,
              dueDate: targetSimDate,
              dueTime: settings.reminderTimes?.defaultFollowUpTime || '11:00',
              type: 'Call',
              purpose: `Archived revisit date reached. Call client to re-engage requirement (restored to ${restoredStatus}).`,
              assignedToId: currentL.ownerId,
              createdById: SYSTEM_USER.id,
              status: 'Pending',
              snoozeCount: 0,
            });
            updatedFollowUps = [newFu, ...updatedFollowUps];

            // Dedicated system user activity log (Bug 2)
            const newLog = await activityLogService.createActivityLog({
              id: crypto.randomUUID(),
              leadId,
              leadName: currentL.companyName,
              userId: SYSTEM_USER.id,
              userName: SYSTEM_USER.name,
              action: 'Archived Lead Re-opened',
              details: `Reached scheduled revisit date. Automatically restored to ${restoredStatus} with follow-up assigned to owner.`,
              oldValue: 'Archived',
              newValue: restoredStatus,
            });
            setActivityLogs((prev) => [newLog, ...prev]);
          }
        }
      }

      // Mark staleNotificationSentAt on leads that had stale alerts triggered (Bug 6)
      if (result.staleLeadIdsNotified.length > 0) {
        for (const leadId of result.staleLeadIdsNotified) {
          const lIndex = updatedLeads.findIndex((l) => l.id === leadId);
          if (lIndex !== -1) {
            const updatedL = await leadService.updateLead(leadId, {
              staleNotificationSentAt: toUTCISOString(),
            });
            updatedLeads[lIndex] = updatedL;
          }
        }
      }

      // Add new notifications via service
      if (result.notifications.length > 0) {
        const mergedNotifs = await notificationService.addNotificationsBatch(result.notifications);
        setNotifications(mergedNotifs);
      }

      setLeads(updatedLeads);
      setFollowUps(updatedFollowUps);
    },
    [followUps, leads, users, settings, notifications]
  );

  const advanceSimulatedDays = useCallback(
    (days: number) => {
      const current = new Date(simulatedDate);
      current.setDate(current.getDate() + days);
      const yyyy = current.getFullYear();
      const mm = String(current.getMonth() + 1).padStart(2, '0');
      const dd = String(current.getDate()).padStart(2, '0');
      const nextDateStr = `${yyyy}-${mm}-${dd}`;

      setSimulatedDateState(nextDateStr);
      localStorage.setItem(SIM_DATE_KEY, nextDateStr);
      runReminderEngine(nextDateStr);
    },
    [simulatedDate, runReminderEngine]
  );

  const resetSimulatedDate = useCallback(() => {
    setSimulatedDateState(APP_CONFIG.defaultSimulatedDate);
    localStorage.setItem(SIM_DATE_KEY, APP_CONFIG.defaultSimulatedDate);
    runReminderEngine(APP_CONFIG.defaultSimulatedDate);
  }, [runReminderEngine]);

  const setSimulatedDate = useCallback(
    (date: string) => {
      setSimulatedDateState(date);
      localStorage.setItem(SIM_DATE_KEY, date);
      runReminderEngine(date);
    },
    [runReminderEngine]
  );

  const resetAllData = useCallback(async () => {
    const [lList, fList, nList, notifList, actList, uList, appSett] = await Promise.all([
      leadService.resetLeads(),
      followUpService.resetFollowUps(),
      noteService.resetNotes(),
      notificationService.resetNotifications(),
      activityLogService.resetActivityLogs(),
      userService.resetUsers(),
      settingsService.resetSettings(),
      consultationService.resetConsultations(),
    ]);

    setLeads(lList);
    setFollowUps(fList);
    setNotes(nList);
    setNotifications(notifList);
    setActivityLogs(actList);
    setUsers(uList);
    setSettings(appSett);
    setSimulatedDateState(APP_CONFIG.defaultSimulatedDate);
    setCurrentUserIdState('u1');
    localStorage.removeItem(SIM_DATE_KEY);
  }, []);

  // -------------------------------------------------------------
  // LEAD CREATION (F02 & GR-01) - Domain validated
  // -------------------------------------------------------------
  const addLead = useCallback(
    (params: AddLeadParams): { success: boolean; leadId?: string; error?: string } => {
      // 1. Validate through pure domain rules
      const validation = canCreateLead({
        companyName: params.companyName,
        contactPerson: params.contactPerson,
        mobile: params.mobile,
        email: params.email,
        pan: params.pan,
        city: params.city,
        followUpDate: params.followUpDate,
        followUpPurpose: params.followUpPurpose,
        duplicateOverrideReason: params.duplicateOverrideReason,
        existingLeads: leads,
      });

      if (!validation.isValid) {
        return { success: false, error: validation.error };
      }

      const leadId = crypto.randomUUID();
      const ownerId = params.ownerId || currentUser.id;
      const followUpAssigneeId = params.followUpAssigneeId || ownerId;
      const followUpId = crypto.randomUUID();

      // Async write to services
      leadService
        .createLead({
          id: leadId,
          companyName: params.companyName.trim(),
          contactPerson: params.contactPerson.trim() || params.companyName.trim(),
          mobile: validation.cleanMobile,
          email: params.email?.trim() || '',
          pan: params.pan?.trim().toUpperCase(),
          city: params.city.trim() || 'Mumbai',
          source: params.source,
          referredBy: params.referredBy?.trim(),
          services: params.services.length > 0 ? params.services : ['GST Return & Audit'],
          priority: params.priority,
          status: 'New',
          ownerId,
          createdById: currentUser.id,
        })
        .then((newLead) => {
          setLeads((prev) => [newLead, ...prev]);
        });

      // MANDATORY next follow-up creation
      followUpService
        .createFollowUp({
          id: followUpId,
          leadId,
          dueDate: params.followUpDate,
          dueTime: params.followUpTime || settings.reminderTimes?.defaultFollowUpTime || '11:00',
          type: params.followUpType,
          purpose: params.followUpPurpose.trim(),
          assignedToId: followUpAssigneeId,
          createdById: currentUser.id,
          status: 'Pending',
          snoozeCount: 0,
        })
        .then((newFu) => {
          setFollowUps((prev) => [newFu, ...prev]);
        });

      // Immutable activity log entry (Rule GR-04)
      const assigneeName = users.find((u) => u.id === followUpAssigneeId)?.name || 'Assignee';
      logActivity(
        leadId,
        params.companyName.trim(),
        'Lead Created',
        `Lead added with ${params.priority} priority. Initial follow-up scheduled for ${params.followUpDate} assigned to ${assigneeName}.`
      );

      return { success: true, leadId };
    },
    [currentUser, leads, users, settings.reminderTimes, logActivity]
  );

  // -------------------------------------------------------------
  // COMPLETE FOLLOW-UP (F07 / Bug 1 fix) - Domain validated & atomic
  // -------------------------------------------------------------
  const completeFollowUp = useCallback(
    async (params: CompleteFollowUpParams): Promise<{ success: boolean; error?: string }> => {
      const targetFu = followUps.find((f) => f.id === params.followUpId);
      if (!targetFu) return { success: false, error: 'Follow-up not found' };

      const lead = leads.find((l) => l.id === targetFu.leadId);
      if (!lead) return { success: false, error: 'Associated lead not found' };

      // 1. Validate through pure domain rules
      const validation = canCompleteFollowUp(params);
      if (!validation.isValid) {
        // BUG 1 FIX: If validation fails, NOTHING may change!
        return { success: false, error: validation.error };
      }

      try {
        const outcome = params.outcome;
        let nextFollowUpData: (Omit<FollowUp, 'id' | 'createdAt' | 'status'> & { id?: string }) | null = null;
        let updatedLeadStatus: LeadStatus = nextStatusAfterOutcome(lead.status, outcome);
        let nextConsecutiveNoAnswers = lead.consecutiveNoAnswers;

        if (outcome === 'Spoke, interested') {
          nextConsecutiveNoAnswers = 0;
          nextFollowUpData = {
            id: crypto.randomUUID(),
            leadId: lead.id,
            dueDate: params.nextFollowUpDate!,
            dueTime: params.nextFollowUpTime || settings.reminderTimes?.defaultFollowUpTime || '11:00',
            type: params.nextFollowUpType || 'Call',
            purpose: params.nextFollowUpPurpose || 'Follow up with interested client',
            assignedToId: params.nextFollowUpAssigneeId || lead.ownerId,
            createdById: currentUser.id,
            snoozeCount: 0,
          };
        } else if (outcome === 'Asked to call later') {
          nextConsecutiveNoAnswers = 0;
          nextFollowUpData = {
            id: crypto.randomUUID(),
            leadId: lead.id,
            dueDate: params.nextFollowUpDate!,
            dueTime: params.nextFollowUpTime || settings.reminderTimes?.defaultFollowUpTime || '11:00',
            type: params.nextFollowUpType || 'Call',
            purpose: params.nextFollowUpPurpose || 'Call back as requested by client',
            assignedToId: params.nextFollowUpAssigneeId || lead.ownerId,
            createdById: currentUser.id,
            snoozeCount: 0,
          };
        } else if (outcome === 'No answer') {
          const retryInfo = calculateNoAnswerRetry(simulatedDate, lead.consecutiveNoAnswers);
          nextConsecutiveNoAnswers = retryInfo.nextAttemptCount;

          nextFollowUpData = {
            id: crypto.randomUUID(),
            leadId: lead.id,
            dueDate: retryInfo.retryDate,
            dueTime: '11:30',
            type: 'Call',
            purpose: retryInfo.purpose,
            assignedToId: targetFu.assignedToId,
            createdById: currentUser.id,
            snoozeCount: 0,
          };

          if (retryInfo.shouldAlertOwner) {
            const newNotif = await notificationService.createNotification({
              id: crypto.randomUUID(),
              userId: lead.ownerId,
              type: 'stale_lead',
              title: `${APP_CONFIG.maxConsecutiveNoAnswersBeforeAlert} Consecutive Unanswered Calls`,
              message: `Lead "${lead.companyName}" had ${nextConsecutiveNoAnswers} consecutive "No answer" calls. Suggest reaching out via WhatsApp or Archiving.`,
              leadId: lead.id,
              leadName: lead.companyName,
              severity: 'warning',
            });
            setNotifications((prev) => [newNotif, ...prev]);
          }
        } else if (outcome === 'Wants a proposal') {
          nextConsecutiveNoAnswers = 0;
          nextFollowUpData = {
            id: crypto.randomUUID(),
            leadId: lead.id,
            dueDate: params.nextFollowUpDate || simulatedDate,
            dueTime: '16:00',
            type: 'Send proposal',
            purpose: params.nextFollowUpPurpose || 'Draft, review, and send formal proposal with quotation',
            assignedToId: params.nextFollowUpAssigneeId || lead.ownerId,
            createdById: currentUser.id,
            snoozeCount: 0,
          };
        }

        // 2. Perform all saves
        const doneFu = await followUpService.completeFollowUp(
          params.followUpId,
          outcome,
          params.outcomeNote,
          currentUser.id,
          nextFollowUpData?.id
        );

        if (nextFollowUpData) {
          const newFu = await followUpService.createFollowUp(nextFollowUpData);
          setFollowUps((prev) => [newFu, ...prev.map((f) => (f.id === doneFu.id ? doneFu : f))]);
        } else if (outcome === 'Not interested' || outcome === 'Not now') {
          const allFu = await followUpService.cancelPendingFollowUpsForLead(lead.id);
          setFollowUps(allFu);
        } else {
          setFollowUps((prev) => prev.map((f) => (f.id === doneFu.id ? doneFu : f)));
        }

        // Update lead (store previousStatus if outcome is 'Not now' - Bug 5)
        const updatedLead = await leadService.updateLead(lead.id, {
          status: updatedLeadStatus,
          previousStatus: outcome === 'Not now' ? lead.status : lead.previousStatus,
          consecutiveNoAnswers: nextConsecutiveNoAnswers,
          closedReason: outcome === 'Not interested' ? params.closedReason : lead.closedReason,
          closedNote: outcome === 'Not interested' ? params.closedNote : lead.closedNote,
          archiveRevisitDate: outcome === 'Not now' ? params.archiveRevisitDate : lead.archiveRevisitDate,
          archiveReason: outcome === 'Not now' ? params.archiveReason : lead.archiveReason,
          lastActivityAt: toUTCISOString(),
        });
        setLeads((prev) => prev.map((l) => (l.id === updatedLead.id ? updatedLead : l)));

        // Save outcome note if provided (Rule GR-03)
        if (params.outcomeNote && params.outcomeNote.trim()) {
          const newNote = await noteService.createNote({
            id: crypto.randomUUID(),
            leadId: lead.id,
            authorId: currentUser.id,
            authorName: currentUser.name,
            content: `Follow-up Outcome (${outcome}): ${params.outcomeNote.trim()}`,
          });
          setNotes((prev) => [newNote, ...prev]);
        }

        await logActivity(
          lead.id,
          lead.companyName,
          'Follow-up Completed',
          `Outcome: "${outcome}". Note: ${params.outcomeNote || 'None'}. Lead status updated to ${updatedLeadStatus}.`,
          lead.status,
          updatedLeadStatus
        );

        // BUG 1 FIX: Delete follow-up's notifications ONLY AFTER validation passes and save succeeds!
        await notificationService.removeNotificationsByFollowUpId(params.followUpId);
        setNotifications((prev) => prev.filter((n) => n.followUpId !== params.followUpId));

        return { success: true };
      } catch (err: any) {
        console.error('Save failed in completeFollowUp:', err);
        return { success: false, error: err?.message || 'Failed to complete follow up' };
      }
    },
    [followUps, leads, simulatedDate, currentUser, settings.reminderTimes, logActivity]
  );

  // -------------------------------------------------------------
  // SCHEDULE / RESCHEDULE FOLLOW-UP (F06 / Rule GR-05)
  // -------------------------------------------------------------
  const scheduleFollowUp = useCallback(
    (
      leadId: string,
      dueDate: string,
      purpose: string,
      type: FollowUpType,
      assignedToId: string,
      snoozeReason?: string
    ): { success: boolean; error?: string } => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return { success: false, error: 'Lead not found' };

      const existingPending = followUps.find((f) => f.leadId === leadId && f.status === 'Pending');

      if (existingPending) {
        const snoozeCheck = canSnoozeFollowUp(existingPending, snoozeReason);
        if (!snoozeCheck.isValid) {
          return { success: false, error: snoozeCheck.error };
        }

        followUpService.rescheduleFollowUp(existingPending.id, dueDate, snoozeReason).then((updatedFu: FollowUp) => {
          setFollowUps((prev) => prev.map((f) => (f.id === updatedFu.id ? updatedFu : f)));
        });
      } else {
        followUpService
          .createFollowUp({
            id: crypto.randomUUID(),
            leadId,
            dueDate,
            dueTime: settings.reminderTimes?.defaultFollowUpTime || '11:00',
            type,
            purpose,
            assignedToId,
            createdById: currentUser.id,
            status: 'Pending',
            snoozeCount: 0,
          })
          .then((newFu) => {
            setFollowUps((prev) => [newFu, ...prev]);
          });
      }

      leadService.updateLead(leadId, { lastActivityAt: toUTCISOString() }).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      const assigneeName = users.find((u) => u.id === assignedToId)?.name || 'Assignee';
      logActivity(
        leadId,
        lead.companyName,
        existingPending ? 'Follow-up Rescheduled' : 'Follow-up Scheduled',
        `${type} scheduled for ${dueDate} assigned to ${assigneeName}. Purpose: ${purpose}.${
          snoozeReason ? ` (Reason: ${snoozeReason})` : ''
        }`
      );

      return { success: true };
    },
    [leads, followUps, currentUser, users, settings.reminderTimes, logActivity]
  );

  const snoozeFollowUp = useCallback(
    (
      followUpId: string,
      daysToAdd: number,
      reason?: string
    ): { success: boolean; error?: string } => {
      const fu = followUps.find((f) => f.id === followUpId);
      if (!fu) return { success: false, error: 'Follow-up not found' };

      const check = canSnoozeFollowUp(fu, reason);
      if (!check.isValid) {
        return { success: false, error: check.error };
      }

      const targetDate = new Date(simulatedDate);
      targetDate.setDate(targetDate.getDate() + daysToAdd);
      const yyyy = targetDate.getFullYear();
      const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
      const dd = String(targetDate.getDate()).padStart(2, '0');
      const newDateStr = `${yyyy}-${mm}-${dd}`;

      return scheduleFollowUp(
        fu.leadId,
        newDateStr,
        `Snoozed: ${fu.purpose}`,
        fu.type,
        fu.assignedToId,
        reason || `Quick snooze +${daysToAdd} day(s)`
      );
    },
    [followUps, simulatedDate, scheduleFollowUp]
  );

  // -------------------------------------------------------------
  // REASSIGN FOLLOW-UP (F08 / Rule GR-02)
  // -------------------------------------------------------------
  const reassignFollowUp = useCallback(
    (followUpId: string, newAssigneeId: string) => {
      const fu = followUps.find((f) => f.id === followUpId);
      if (!fu) return;

      const lead = leads.find((l) => l.id === fu.leadId);
      if (!lead) return;

      const reassignment = preserveLeadOwnershipOnReassign(lead, newAssigneeId);

      const oldAssignee = users.find((u) => u.id === fu.assignedToId)?.name || 'Previous';
      const newAssignee = users.find((u) => u.id === newAssigneeId)?.name || 'New';
      const ownerName = users.find((u) => u.id === reassignment.leadOwnerId)?.name || 'Owner';

      followUpService.reassignFollowUp(followUpId, newAssigneeId).then((updatedFu) => {
        setFollowUps((prev) => prev.map((f) => (f.id === updatedFu.id ? updatedFu : f)));
      });

      logActivity(
        lead.id,
        lead.companyName,
        'Follow-up Reassigned',
        `Follow-up reassigned from ${oldAssignee} to ${newAssignee}. Lead owner remains ${ownerName} (Rule GR-02).`
      );

      notificationService
        .createNotification({
          id: crypto.randomUUID(),
          userId: newAssigneeId,
          type: 'followup_assigned',
          title: 'Follow-up Reassigned to You',
          message: `${currentUser.name} transferred a follow-up for "${lead.companyName}" to you. Due date: ${fu.dueDate}.`,
          leadId: lead.id,
          leadName: lead.companyName,
          followUpId,
          severity: 'info',
        })
        .then((newNotif) => {
          setNotifications((prev) => [newNotif, ...prev]);
        });
    },
    [followUps, leads, users, currentUser, logActivity]
  );

  // -------------------------------------------------------------
  // ADD NOTE (Rule GR-03: Permanent history)
  // -------------------------------------------------------------
  const addNote = useCallback(
    (leadId: string, content: string) => {
      if (!content.trim()) return;
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return;

      noteService
        .createNote({
          id: crypto.randomUUID(),
          leadId,
          authorId: currentUser.id,
          authorName: currentUser.name,
          content: content.trim(),
        })
        .then((newNote) => {
          setNotes((prev) => [newNote, ...prev]);
        });

      leadService.updateLead(leadId, { lastActivityAt: toUTCISOString() }).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      logActivity(leadId, lead.companyName, 'Note Added', content.trim());
    },
    [leads, currentUser, logActivity]
  );

  // -------------------------------------------------------------
  // LOG CONSULTATION (F05) - Domain state transition
  // -------------------------------------------------------------
  const logConsultation = useCallback(
    (
      leadId: string,
      mode: 'Call' | 'Meeting' | 'Video',
      attendees: string,
      requirements: string,
      docs: string,
      consultationNotes: string,
      nextStepOutcome?: FollowUpOutcome,
      nextDate?: string,
      nextPurpose?: string
    ) => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return;

      const newStatus = nextStatusAfterConsultation(lead.status);

      consultationService
        .createConsultation({
          id: crypto.randomUUID(),
          leadId,
          conductedById: currentUser.id,
          conductedByName: currentUser.name,
          dateTime: toUTCISOString(),
          mode,
          attendees,
          requirementsCaptured: requirements,
          documentsReceived: docs,
          notes: consultationNotes,
        })
        .then(() => {});

      if (consultationNotes.trim()) {
        noteService
          .createNote({
            id: crypto.randomUUID(),
            leadId,
            authorId: currentUser.id,
            authorName: currentUser.name,
            content: `Consultation (${mode}): ${consultationNotes.trim()}`,
          })
          .then((newNote) => {
            setNotes((prev) => [newNote, ...prev]);
          });
      }

      if (nextDate && nextPurpose) {
        scheduleFollowUp(
          leadId,
          nextDate,
          nextPurpose,
          mode === 'Call' ? 'Call' : 'Meeting',
          lead.ownerId
        );
      }

      leadService.updateLead(leadId, { status: newStatus, lastActivityAt: toUTCISOString() }).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      logActivity(
        leadId,
        lead.companyName,
        'Consultation Logged',
        `Client consultation held via ${mode}. Requirements: ${requirements.slice(0, 80)}...`,
        lead.status,
        newStatus
      );
    },
    [leads, currentUser, scheduleFollowUp, logActivity]
  );

  // -------------------------------------------------------------
  // CLOSE LEAD (F11 / Rule GR-07) - Domain validated
  // -------------------------------------------------------------
  const closeLead = useCallback(
    (leadId: string, reason: ClosedReason, note?: string) => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return;

      const validation = canCloseLead(reason);
      if (!validation.isValid) return;

      leadService.closeLead(leadId, reason, note).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      followUpService.cancelPendingFollowUpsForLead(leadId).then((allFu) => {
        setFollowUps(allFu);
      });

      notificationService.removeNotificationsByLeadId(leadId).then(() => {
        setNotifications((prev) => prev.filter((n) => n.leadId !== leadId));
      });

      logActivity(
        leadId,
        lead.companyName,
        'Lead Closed',
        `Closed with mandatory reason: "${reason}". Note: ${note || 'None'}. All pending follow-ups cancelled.`,
        lead.status,
        'Closed'
      );
    },
    [leads, logActivity]
  );

  // -------------------------------------------------------------
  // ARCHIVE LEAD (F11 / Rule GR-07 & BR-10 / Bug 5) - Domain validated
  // -------------------------------------------------------------
  const archiveLead = useCallback(
    (leadId: string, revisitDate: string, reason: string) => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return;

      const validation = canArchiveLead(revisitDate, reason);
      if (!validation.isValid) return;

      // Preserves previousStatus via leadService
      leadService.archiveLead(leadId, revisitDate, reason).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      followUpService.cancelPendingFollowUpsForLead(leadId).then((allFu) => {
        setFollowUps(allFu);
      });

      notificationService.removeNotificationsByLeadId(leadId).then(() => {
        setNotifications((prev) => prev.filter((n) => n.leadId !== leadId));
      });

      logActivity(
        leadId,
        lead.companyName,
        'Lead Archived',
        `Archived until ${revisitDate}. Mandatory reason: "${reason}". (Previous status: ${lead.status} saved).`,
        lead.status,
        'Archived'
      );
    },
    [leads, logActivity]
  );

  // -------------------------------------------------------------
  // REOPEN LEAD (F11 / Rule GR-07 & GR-01 / Bug 5) - Domain validated
  // -------------------------------------------------------------
  const reopenLead = useCallback(
    (leadId: string, reason: string, followUpDate: string, followUpPurpose: string) => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return;

      const validation = canReopenLead(reason, followUpDate, followUpPurpose);
      if (!validation.isValid) return;

      const targetStatus = lead.previousStatus || 'New';
      leadService.reopenLead(leadId, targetStatus).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      followUpService
        .createFollowUp({
          id: crypto.randomUUID(),
          leadId,
          dueDate: followUpDate,
          dueTime: settings.reminderTimes?.defaultFollowUpTime || '11:00',
          type: 'Call',
          purpose: followUpPurpose,
          assignedToId: lead.ownerId,
          createdById: currentUser.id,
          status: 'Pending',
          snoozeCount: 0,
        })
        .then((newFu) => {
          setFollowUps((prev) => [newFu, ...prev]);
        });

      logActivity(
        leadId,
        lead.companyName,
        'Lead Re-opened',
        `Reopened to ${targetStatus}. Reason: "${reason}". Mandatory next step scheduled for ${followUpDate}.`,
        'Archived',
        targetStatus
      );
    },
    [leads, currentUser, settings.reminderTimes, logActivity]
  );

  const updateLeadPriority = useCallback(
    (leadId: string, priority: Priority) => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead || lead.priority === priority) return;

      leadService.updateLead(leadId, { priority, lastActivityAt: toUTCISOString() }).then((updatedL) => {
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
      });

      logActivity(
        leadId,
        lead.companyName,
        'Priority Changed',
        `Priority changed from ${lead.priority} to ${priority}.`,
        lead.priority,
        priority
      );
    },
    [leads, logActivity]
  );

  // -------------------------------------------------------------
  // CHANGE OWNER & BULK REASSIGN
  // -------------------------------------------------------------
  const changeLeadOwner = useCallback(
    async (
      leadId: string,
      newOwnerId: string,
      reason: string,
      movePendingFollowUps = false
    ): Promise<{ success: boolean; error?: string }> => {
      if (!reason.trim()) {
        return { success: false, error: 'Reason for changing owner is mandatory.' };
      }
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return { success: false, error: 'Lead not found' };

      const oldOwner = users.find((u) => u.id === lead.ownerId);
      const newOwner = users.find((u) => u.id === newOwnerId);
      if (!newOwner) return { success: false, error: 'New owner not found' };

      const updatedLead = await leadService.updateLead(leadId, {
        ownerId: newOwnerId,
        lastActivityAt: toUTCISOString(),
      });

      let updatedFollowUps = [...followUps];
      if (movePendingFollowUps) {
        for (const fu of followUps) {
          if (fu.leadId === leadId && fu.status === 'Pending') {
            const updatedFu = await followUpService.updateFollowUp(fu.id, {
              assignedToId: newOwnerId,
            });
            updatedFollowUps = updatedFollowUps.map((f) => (f.id === fu.id ? updatedFu : f));
          }
        }
      }

      await logActivity(
        leadId,
        lead.companyName,
        'Owner Changed',
        `Owner transferred from ${oldOwner?.name || 'Previous'} to ${newOwner.name}. Reason: ${reason.trim()}.${movePendingFollowUps ? ' Pending follow-ups moved to new owner.' : ' Pending follow-ups kept with current assignees.'}`,
        oldOwner?.name || lead.ownerId,
        newOwner.name
      );

      setLeads((prev) => prev.map((l) => (l.id === leadId ? updatedLead : l)));
      setFollowUps(updatedFollowUps);
      return { success: true };
    },
    [leads, users, followUps, logActivity]
  );

  const bulkReassignLeads = useCallback(
    async (
      leadIds: string[],
      newOwnerId: string,
      movePendingFollowUps = true
    ): Promise<{ success: boolean; error?: string }> => {
      if (!leadIds.length) return { success: false, error: 'No leads selected' };
      const newOwner = users.find((u) => u.id === newOwnerId);
      if (!newOwner) return { success: false, error: 'Target owner not found' };

      let currentLeads = [...leads];
      let currentFollowUps = [...followUps];

      for (const leadId of leadIds) {
        const lead = currentLeads.find((l) => l.id === leadId);
        if (!lead) continue;
        const oldOwner = users.find((u) => u.id === lead.ownerId);

        const updatedLead = await leadService.updateLead(leadId, {
          ownerId: newOwnerId,
          lastActivityAt: toUTCISOString(),
        });
        currentLeads = currentLeads.map((l) => (l.id === leadId ? updatedLead : l));

        if (movePendingFollowUps) {
          for (const fu of currentFollowUps) {
            if (fu.leadId === leadId && fu.status === 'Pending') {
              const updatedFu = await followUpService.updateFollowUp(fu.id, {
                assignedToId: newOwnerId,
              });
              currentFollowUps = currentFollowUps.map((f) => (f.id === fu.id ? updatedFu : f));
            }
          }
        }

        await logActivity(
          leadId,
          lead.companyName,
          'Bulk Reassign',
          `Lead owner reassigned to ${newOwner.name} via bulk action.`,
          oldOwner?.name || lead.ownerId,
          newOwner.name
        );
      }

      setLeads(currentLeads);
      setFollowUps(currentFollowUps);
      return { success: true };
    },
    [leads, users, followUps, logActivity]
  );

  // -------------------------------------------------------------
  // USER MANAGEMENT (Admin Only)
  // -------------------------------------------------------------
  const addUser = useCallback(
    async (userData: Omit<User, 'id' | 'avatarColor'>): Promise<User> => {
      const colors = [
        'bg-blue-600 text-white',
        'bg-purple-600 text-white',
        'bg-emerald-600 text-white',
        'bg-indigo-600 text-white',
        'bg-teal-600 text-white',
        'bg-amber-600 text-white',
        'bg-rose-600 text-white',
      ];
      const avatarColor = colors[users.length % colors.length];
      const newUser: User = {
        ...userData,
        id: `u-${Date.now()}`,
        avatarColor,
      };

      await userService.createUser(newUser);
      setUsers((prev) => [...prev, newUser]);

      await logActivity(
        'users-admin',
        'Users Master',
        'User Created',
        `New user "${newUser.name}" (${newUser.role}) added to system.`,
        undefined,
        newUser.name
      );

      return newUser;
    },
    [users, logActivity]
  );

  const updateUser = useCallback(
    async (userId: string, updates: Partial<User>): Promise<{ success: boolean; error?: string }> => {
      const targetUser = users.find((u) => u.id === userId);
      if (!targetUser) return { success: false, error: 'User not found' };

      // Rule: At least one active Admin must always exist.
      const wouldBeActive = updates.active !== undefined ? updates.active : targetUser.active;
      const wouldBeRole = updates.role !== undefined ? updates.role : targetUser.role;

      if (targetUser.role === 'admin' && (!wouldBeActive || wouldBeRole !== 'admin')) {
        const remainingActiveAdmins = users.filter(
          (u) => u.id !== userId && u.active && u.role === 'admin'
        );
        if (remainingActiveAdmins.length === 0) {
          return {
            success: false,
            error: 'Cannot modify this admin: At least one active Admin must always exist in the firm.',
          };
        }
      }

      const updated = await userService.updateUser(userId, updates);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));

      await logActivity(
        'users-admin',
        'Users Master',
        'User Updated',
        `User "${updated.name}" details updated: ${Object.keys(updates).join(', ')}.`,
        JSON.stringify(targetUser),
        JSON.stringify(updated)
      );

      return { success: true };
    },
    [users, logActivity]
  );

  const deactivateUser = useCallback(
    async (
      userId: string,
      reassignToUserId?: string
    ): Promise<{ success: boolean; error?: string }> => {
      const targetUser = users.find((u) => u.id === userId);
      if (!targetUser) return { success: false, error: 'User not found' };

      // Check admin rule
      if (targetUser.role === 'admin') {
        const remainingActiveAdmins = users.filter(
          (u) => u.id !== userId && u.active && u.role === 'admin'
        );
        if (remainingActiveAdmins.length === 0) {
          return {
            success: false,
            error: 'Cannot deactivate user: At least one active Admin must always exist.',
          };
        }
      }

      // Check open leads and pending follow-ups
      const openLeads = leads.filter(
        (l) => l.ownerId === userId && l.status !== 'Closed' && l.status !== 'Archived' && l.status !== 'Converted'
      );
      const pendingFus = followUps.filter(
        (f) => f.assignedToId === userId && f.status === 'Pending'
      );

      if ((openLeads.length > 0 || pendingFus.length > 0) && !reassignToUserId) {
        return {
          success: false,
          error: `Cannot deactivate ${targetUser.name}: User currently owns ${openLeads.length} open lead(s) and has ${pendingFus.length} pending follow-up(s). Reassignment is required first.`,
        };
      }

      // If reassignToUserId provided, reassign everything first
      if (reassignToUserId) {
        const targetNewOwner = users.find((u) => u.id === reassignToUserId && u.active);
        if (!targetNewOwner) {
          return { success: false, error: 'Reassignment target user must be active.' };
        }

        let updatedLeads = [...leads];
        for (const ld of openLeads) {
          const updatedLd = await leadService.updateLead(ld.id, {
            ownerId: reassignToUserId,
            lastActivityAt: toUTCISOString(),
          });
          updatedLeads = updatedLeads.map((l) => (l.id === ld.id ? updatedLd : l));
          await logActivity(
            ld.id,
            ld.companyName,
            'Owner Reassigned on Deactivation',
            `Reassigned from ${targetUser.name} to ${targetNewOwner.name} due to consultant deactivation.`,
            targetUser.name,
            targetNewOwner.name
          );
        }

        let updatedFollowUps = [...followUps];
        for (const fu of pendingFus) {
          const updatedFu = await followUpService.updateFollowUp(fu.id, {
            assignedToId: reassignToUserId,
          });
          updatedFollowUps = updatedFollowUps.map((f) => (f.id === fu.id ? updatedFu : f));
        }

        setLeads(updatedLeads);
        setFollowUps(updatedFollowUps);
      }

      // Deactivate user
      const updatedUser = await userService.updateUser(userId, { active: false });
      setUsers((prev) => prev.map((u) => (u.id === userId ? updatedUser : u)));

      await logActivity(
        'users-admin',
        'Users Master',
        'User Deactivated',
        `User "${targetUser.name}" (${targetUser.role}) was deactivated.${reassignToUserId ? ` Open leads and follow-ups transferred to new owner.` : ''}`,
        'Active: true',
        'Active: false'
      );

      return { success: true };
    },
    [users, leads, followUps, logActivity]
  );

  const setUserOnLeave = useCallback(
    async (
      userId: string,
      fromDate: string,
      toDate: string,
      backupUserId: string
    ): Promise<{ success: boolean; error?: string }> => {
      const user = users.find((u) => u.id === userId);
      if (!user) return { success: false, error: 'User not found' };
      if (!fromDate || !toDate) return { success: false, error: 'Leave from and to dates are required.' };
      if (fromDate > toDate) return { success: false, error: 'Leave from date cannot be after to date.' };
      if (!backupUserId) return { success: false, error: 'Backup user is required.' };
      if (backupUserId === userId) return { success: false, error: 'Backup user must be different from user on leave.' };

      const backup = users.find((u) => u.id === backupUserId && u.active);
      if (!backup) return { success: false, error: 'Backup user not found or inactive.' };

      const updated = await userService.updateUser(userId, {
        onLeaveFrom: fromDate,
        onLeaveTo: toDate,
        backupUserId,
      });

      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));

      await logActivity(
        'users-admin',
        'Users Master',
        'Marked On Leave',
        `${user.name} marked on leave from ${fromDate} to ${toDate}. Backup: ${backup.name}.`,
        'Active on duty',
        `On Leave (${fromDate} to ${toDate}) covering by ${backup.name}`
      );

      // Trigger reminder evaluation with new leave config
      runReminderEngine(simulatedDate);

      return { success: true };
    },
    [users, logActivity, simulatedDate, runReminderEngine]
  );

  const cancelUserLeave = useCallback(
    async (userId: string) => {
      const user = users.find((u) => u.id === userId);
      if (!user) return;

      const updated = await userService.updateUser(userId, {
        onLeaveFrom: undefined,
        onLeaveTo: undefined,
        backupUserId: undefined,
      });

      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));

      await logActivity(
        'users-admin',
        'Users Master',
        'Leave Ended',
        `Leave ended for ${user.name}. Returned to active duty.`,
        `On Leave until ${user.onLeaveTo}`,
        'Active on duty'
      );

      runReminderEngine(simulatedDate);
    },
    [users, logActivity, simulatedDate, runReminderEngine]
  );

  // Notification actions
  const markNotificationAsRead = useCallback((id: string) => {
    notificationService.markNotificationAsRead(id).then((updatedNotif: Notification) => {
      setNotifications((prev) => prev.map((n) => (n.id === updatedNotif.id ? updatedNotif : n)));
    });
  }, []);

  const markAllNotificationsAsRead = useCallback(() => {
    notificationService.markAllNotificationsAsRead(currentUser.id).then(async () => {
      const allNotifs = await notificationService.getNotifications();
      setNotifications(allNotifs);
    });
  }, [currentUser]);

  const clearNotification = useCallback((id: string) => {
    notificationService.removeNotification(id).then(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    });
  }, []);

  // Filtered stats (using dynamic settings & visibility enforcement)
  const overdueCount = useMemo(() => {
    return followUps.filter((f) => {
      if (f.status !== 'Pending') return false;
      const lead = leads.find((l) => l.id === f.leadId);
      if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return false;
      if (currentUser.role !== 'admin') {
        if (!settings.visibility.consultantsCanViewOtherLeads) {
          if (lead.ownerId !== currentUser.id && f.assignedToId !== currentUser.id) return false;
        } else {
          if (f.assignedToId !== currentUser.id && lead.ownerId !== currentUser.id) return false;
        }
      }
      return f.dueDate < simulatedDate;
    }).length;
  }, [followUps, leads, simulatedDate, currentUser, settings.visibility]);

  const dueTodayCount = useMemo(() => {
    return followUps.filter((f) => {
      if (f.status !== 'Pending') return false;
      const lead = leads.find((l) => l.id === f.leadId);
      if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return false;
      if (currentUser.role !== 'admin') {
        if (!settings.visibility.consultantsCanViewOtherLeads) {
          if (lead.ownerId !== currentUser.id && f.assignedToId !== currentUser.id) return false;
        } else {
          if (f.assignedToId !== currentUser.id && lead.ownerId !== currentUser.id) return false;
        }
      }
      return f.dueDate === simulatedDate;
    }).length;
  }, [followUps, leads, simulatedDate, currentUser, settings.visibility]);

  const noNextStepCount = useMemo(() => {
    return leads.filter((lead) => {
      if (currentUser.role !== 'admin') {
        if (lead.ownerId !== currentUser.id) return false;
      }
      return domainCheckNoNextStep(lead, followUps);
    }).length;
  }, [leads, followUps, currentUser]);

  const staleCount = useMemo(() => {
    return leads.filter((lead) => {
      if (currentUser.role !== 'admin') {
        if (lead.ownerId !== currentUser.id) return false;
      }
      return domainIsLeadStale(lead, simulatedDate, settings.staleLimits);
    }).length;
  }, [leads, simulatedDate, currentUser, settings.staleLimits]);

  return (
    <AppContext.Provider
      value={{
        users,
        currentUser,
        setCurrentUser,
        simulatedDate,
        setSimulatedDate,
        advanceSimulatedDays,
        resetSimulatedDate,
        resetAllData,

        settings,
        updateSettings,
        resetSettings,

        leads,
        followUps,
        notes,
        notifications,
        activityLogs,

        getLeadPendingFollowUp,
        getLeadFollowUps,
        getLeadNotes,
        getLeadActivities,
        isLeadStale,
        findDuplicates,

        addLead,
        addNote,
        completeFollowUp,
        scheduleFollowUp,
        snoozeFollowUp,
        reassignFollowUp,
        logConsultation,
        closeLead,
        archiveLead,
        reopenLead,
        updateLeadPriority,

        changeLeadOwner,
        bulkReassignLeads,

        addUser,
        updateUser,
        deactivateUser,
        setUserOnLeave,
        cancelUserLeave,

        markNotificationAsRead,
        markAllNotificationsAsRead,
        clearNotification,

        overdueCount,
        dueTodayCount,
        noNextStepCount,
        staleCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
