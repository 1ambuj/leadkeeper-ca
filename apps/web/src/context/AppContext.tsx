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
  ImportHistoryRecord,
  EmailOutboxRecord,
} from '@shared/types';
import { APP_CONFIG, DEFAULT_APP_SETTINGS, SYSTEM_USER } from '@shared/config/appConfig';
import {
  leadService,
  followUpService,
  noteService,
  notificationService,
  activityLogService,
  consultationService,
  userService,
  settingsService,
  importHistoryService,
  emailService,
} from '../services';
import * as authApi from '../services/authApi';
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
  runReminderJob,
  planCreateUser,
  planUpdateUser,
  planUserDeactivation,
  planStartLeave,
  planEndLeave,
  canEditLead,
  getVisibleLeads,
  planOwnerChange,
  reminderCopy,
  buildImportedRecords,
} from '@shared/domain';
import { toUTCISOString } from '@shared/utils/dateUtils';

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
  estimatedFeePaise?: number | null;
  expectedCloseDate?: string | null;
  statutoryDeadline?: string | null;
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

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AppContextType {
  users: User[];
  currentUser: User;
  /** @deprecated Demo impersonation — prefer login/logout. Kept for internal resolve after auth. */
  setCurrentUser: (user: User) => void;
  authStatus: AuthStatus;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  simulatedDate: string; // YYYY-MM-DD
  simulatedTime: string; // HH:mm
  setSimulatedDate: (date: string) => void;
  setSimulatedTime: (time: string) => void;
  lastJobSummary: string;
  advanceSimulatedDays: (days: number) => void;
  resetSimulatedDate: () => void;
  resetAllData: () => void;

  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => Promise<AppSettings>;
  resetSettings: () => Promise<AppSettings>;

  leads: Lead[];
  visibleLeads: Lead[];
  followUps: FollowUp[];
  notes: Note[];
  notifications: Notification[];
  emailOutbox: EmailOutboxRecord[];
  updateNotificationPreferences: (prefs: { emailDigest: boolean; emailReminders: boolean }) => Promise<void>;
  activityLogs: ActivityLog[];

  // Lead queries
  getLeadPendingFollowUp: (leadId: string) => FollowUp | undefined;
  getLeadFollowUps: (leadId: string) => FollowUp[];
  getLeadNotes: (leadId: string) => Note[];
  getLeadActivities: (leadId: string) => ActivityLog[];
  isLeadStale: (lead: Lead) => boolean;
  findDuplicates: (mobile: string, email?: string, pan?: string, excludeLeadId?: string) => Lead[];

  // Actions
  addLead: (
    params: AddLeadParams
  ) => Promise<{ success: boolean; leadId?: string; error?: string }>;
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
  updateLeadPipeline: (
    leadId: string,
    updates: {
      estimatedFeePaise?: number | null;
      expectedCloseDate?: string | null;
      statutoryDeadline?: string | null;
    }
  ) => Promise<{ success: boolean; error?: string }>;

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
    reason: string,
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

  importHistory: ImportHistoryRecord[];
  commitLeadImport: (params: {
    rows: Parameters<typeof buildImportedRecords>[0]['rows'];
    fileName: string;
    fileHash: string;
    includeDuplicates: boolean;
    duplicateReason: string;
    skippedCount: number;
    errorCount: number;
  }) => Promise<{ success: boolean; error?: string; imported?: number }>;
  logExport: (what: string, rowCount: number) => Promise<void>;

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
const SIM_TIME_KEY = 'ssa_sim_time_v2';

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUserId, setCurrentUserIdState] = useState<string>('');
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [simulatedDate, setSimulatedDateState] = useState<string>(() => {
    return localStorage.getItem(SIM_DATE_KEY) || APP_CONFIG.defaultSimulatedDate;
  });
  const [simulatedTime, setSimulatedTimeState] = useState<string>(() => {
    return localStorage.getItem(SIM_TIME_KEY) || '09:00';
  });
  const [lastJobSummary, setLastJobSummary] = useState('');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [emailOutbox, setEmailOutbox] = useState<EmailOutboxRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [importHistory, setImportHistory] = useState<ImportHistoryRecord[]>([]);

  const applySessionUser = useCallback(async (session: { id: string; email: string }, userList: User[]) => {
    const match =
      userList.find((u) => u.id === session.id) ||
      userList.find((u) => u.email.toLowerCase() === session.email.toLowerCase());
    if (!match) {
      throw new Error(
        `Signed in as ${session.email}, but that user is not in /api/users. Run migrate + seed.`
      );
    }
    setCurrentUserIdState(match.id);
    await userService.setCurrentUserId(match.id);
    return match;
  }, []);

  const loadAppData = useCallback(async () => {
    const [uList, lList, fList, nList, notifList, actList, appSett, history, outbox] =
      await Promise.all([
        userService.getUsers(),
        leadService.getAllLeads(),
        followUpService.getFollowUps(),
        noteService.getNotes(),
        notificationService.getNotifications(),
        activityLogService.getActivityLogs(),
        settingsService.getSettings(),
        importHistoryService.getImportHistory(),
        emailService.getOutbox(),
      ]);

    setUsers(uList);
    setLeads(lList);
    setFollowUps(fList);
    setNotes(nList);
    setNotifications(notifList);
    setActivityLogs(actList);
    setSettings(appSett);
    setImportHistory(history);
    setEmailOutbox(outbox);
    return uList;
  }, []);

  // Boot: restore session from httpOnly cookie via /api/auth/me
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const session = await authApi.me();
        if (cancelled) return;
        const uList = await loadAppData();
        if (cancelled) return;
        await applySessionUser(session, uList);
        if (!cancelled) setAuthStatus('authenticated');
      } catch {
        if (!cancelled) setAuthStatus('unauthenticated');
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [applySessionUser, loadAppData]);

  const currentUser = useMemo(() => {
    return (
      users.find((u) => u.id === currentUserId) ||
      users[0] || {
        id: currentUserId || 'pending',
        name: 'Loading…',
        shortName: '…',
        email: '',
        mobile: '',
        role: 'consultant' as const,
        designation: '',
        active: true,
        avatarColor: 'bg-slate-500 text-white',
      }
    );
  }, [users, currentUserId]);

  const setCurrentUser = useCallback((u: User) => {
    setCurrentUserIdState(u.id);
    userService.setCurrentUserId(u.id);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await authApi.login(email, password);
      const uList = await loadAppData();
      await applySessionUser(session, uList);
      setAuthStatus('authenticated');
    },
    [applySessionUser, loadAppData]
  );

  // Keep the bell in sync with the server reminder job (no Socket.io).
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const list = await notificationService.getNotifications();
        if (!cancelled) setNotifications(list);
      } catch {
        /* offline / 401 — ignore until next tick */
      }
    };
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authStatus]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAuthStatus('unauthenticated');
    }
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
    async (targetSimDate: string, usersOverride?: User[], timeOverride?: string) => {
      const usersForJob = usersOverride ?? users;
      const nowTime = timeOverride || simulatedTime;
      const result = runReminderJob(
        followUps,
        leads,
        targetSimDate,
        usersForJob,
        settings,
        notifications,
        nowTime,
        typeof window !== 'undefined' ? window.location.origin : ''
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
            }, SYSTEM_USER, followUps);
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
            }, SYSTEM_USER, followUps);
            updatedLeads[lIndex] = updatedL;
          }
        }
      }

      // Add new notifications via service
      if (result.notifications.length > 0) {
        const mergedNotifs = await notificationService.addNotificationsBatch(result.notifications);
        setNotifications(mergedNotifs);
      }

      for (const email of result.emails) {
        await emailService.send(email.to, email.subject, email.body, email.relatedType, email.relatedId, email.userId);
      }
      if (result.emails.length > 0) {
        setEmailOutbox(await emailService.getOutbox());
      }

      const created = result.notifications.length + result.emails.length;
      setLastJobSummary(
        created === 0
          ? `No new notifications or emails at ${targetSimDate.slice(0, 10)} ${nowTime}.`
          : `Created ${result.notifications.length} notification(s) and ${result.emails.length} email(s) at ${targetSimDate.slice(0, 10)} ${nowTime}.`
      );

      setLeads(updatedLeads);
      setFollowUps(updatedFollowUps);
    },
    [followUps, leads, users, settings, notifications, simulatedTime]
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
    setSimulatedTimeState('09:00');
    localStorage.setItem(SIM_DATE_KEY, APP_CONFIG.defaultSimulatedDate);
    localStorage.setItem(SIM_TIME_KEY, '09:00');
    runReminderEngine(APP_CONFIG.defaultSimulatedDate, undefined, '09:00');
  }, [runReminderEngine]);

  const setSimulatedDate = useCallback(
    (date: string) => {
      setSimulatedDateState(date);
      localStorage.setItem(SIM_DATE_KEY, date);
      runReminderEngine(date);
    },
    [runReminderEngine]
  );

  const setSimulatedTime = useCallback(
    (time: string) => {
      setSimulatedTimeState(time);
      localStorage.setItem(SIM_TIME_KEY, time);
      runReminderEngine(simulatedDate, undefined, time);
    },
    [runReminderEngine, simulatedDate]
  );

  const resetAllData = useCallback(async () => {
    // Product data lives in Postgres — reload from API (does not wipe DB).
    const uList = await loadAppData();
    if (currentUserId) {
      const stillThere = uList.find((u) => u.id === currentUserId);
      if (stillThere) setCurrentUserIdState(stillThere.id);
      else if (uList[0]) setCurrentUserIdState(uList[0].id);
    }
    setLastJobSummary('');
    setSimulatedDateState(APP_CONFIG.defaultSimulatedDate);
    setSimulatedTimeState('09:00');
    localStorage.removeItem(SIM_DATE_KEY);
    localStorage.removeItem(SIM_TIME_KEY);
  }, [loadAppData, currentUserId]);

  // -------------------------------------------------------------
  // LEAD CREATION (F02 & GR-01) - Domain validated
  // -------------------------------------------------------------
  const addLead = useCallback(
    async (
      params: AddLeadParams
    ): Promise<{ success: boolean; leadId?: string; error?: string }> => {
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

      const ownerId = params.ownerId || currentUser.id;
      const followUpAssigneeId = params.followUpAssigneeId || ownerId;

      try {
        const newLead = await leadService.createLead({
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
          estimatedFeePaise: params.estimatedFeePaise ?? null,
          expectedCloseDate: params.expectedCloseDate ?? null,
          statutoryDeadline: params.statutoryDeadline ?? null,
        });
        setLeads((prev) => [newLead, ...prev]);

        const newFu = await followUpService.createFollowUp({
          leadId: newLead.id,
          dueDate: params.followUpDate,
          dueTime: params.followUpTime || settings.reminderTimes?.defaultFollowUpTime || '11:00',
          type: params.followUpType,
          purpose: params.followUpPurpose.trim(),
          assignedToId: followUpAssigneeId,
          createdById: currentUser.id,
          snoozeCount: 0,
        });
        setFollowUps((prev) => [newFu, ...prev]);

        const assigneeName = users.find((u) => u.id === followUpAssigneeId)?.name || 'Assignee';
        await logActivity(
          newLead.id,
          params.companyName.trim(),
          'Lead Created',
          `Lead added with ${params.priority} priority. Initial follow-up scheduled for ${params.followUpDate} assigned to ${assigneeName}.`
        );

        return { success: true, leadId: newLead.id };
      } catch (err: unknown) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to create lead',
        };
      }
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
      const edit = canEditLead(currentUser, lead, followUps);
      if (!edit.allowed) return { success: false, error: edit.error };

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
            const copy = reminderCopy.consecutiveNoAnswer({
              companyName: lead.companyName,
              count: nextConsecutiveNoAnswers,
            });
            const newNotif = await notificationService.createNotification({
              id: crypto.randomUUID(),
              userId: lead.ownerId,
              type: 'stale_lead',
              title: copy.title,
              message: copy.message,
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

        const result = await followUpService.completeFollowUpApi(params.followUpId, {
          outcome,
          outcomeNote: params.outcomeNote,
          nextFollowUpDate: nextFollowUpData?.dueDate,
          nextFollowUpType: nextFollowUpData?.type,
          nextFollowUpPurpose: nextFollowUpData?.purpose,
          nextFollowUpAssigneeId: nextFollowUpData?.assignedToId,
          nextFollowUpDueTime: nextFollowUpData?.dueTime,
          closedReason: params.closedReason,
          closedNote: params.closedNote,
          archiveRevisitDate: params.archiveRevisitDate,
          archiveReason: params.archiveReason,
          consecutiveNoAnswers: nextConsecutiveNoAnswers,
        });

        setLeads((prev) =>
          prev.map((l) => (l.id === result.lead.id ? result.lead : l))
        );
        setFollowUps((prev) => {
          const withoutDone = prev.map((f) =>
            f.id === result.completedFollowUp.id ? result.completedFollowUp : f
          );
          if (result.nextFollowUp) {
            return [result.nextFollowUp, ...withoutDone];
          }
          if (outcome === 'Not interested' || outcome === 'Not now') {
            return withoutDone.map((f) =>
              f.leadId === lead.id && f.status === 'Pending' && f.id !== result.completedFollowUp.id
                ? { ...f, status: 'Cancelled' as const }
                : f
            );
          }
          return withoutDone;
        });
        updatedLeadStatus = result.lead.status;

        if (params.outcomeNote && params.outcomeNote.trim()) {
          const newNote = await noteService.createNote({
            leadId: lead.id,
            authorId: currentUser.id,
            authorName: currentUser.name,
            content: `Follow-up Outcome (${outcome}): ${params.outcomeNote.trim()}`,
          }, currentUser, lead, followUps);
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
      const edit = canEditLead(currentUser, lead, followUps);
      if (!edit.allowed) return { success: false, error: edit.error };

      const existingPending = followUps.find((f) => f.leadId === leadId && f.status === 'Pending');

      if (existingPending) {
        const snoozeCheck = canSnoozeFollowUp(existingPending, snoozeReason);
        if (!snoozeCheck.isValid) {
          return { success: false, error: snoozeCheck.error };
        }

        followUpService.rescheduleFollowUp(existingPending.id, dueDate, snoozeReason, currentUser, lead, followUps).then((updatedFu: FollowUp) => {
          setFollowUps((prev) => prev.map((f) => (f.id === updatedFu.id ? updatedFu : f)));
        });
        notificationService.removeNotificationsByFollowUpId(existingPending.id).then(() => {
          setNotifications((prev) => prev.filter((item) => item.followUpId !== existingPending.id));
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

      leadService.updateLead(leadId, { lastActivityAt: toUTCISOString() }, currentUser, followUps).then((updatedL) => {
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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      const reassignment = preserveLeadOwnershipOnReassign(lead, newAssigneeId);

      const oldAssignee = users.find((u) => u.id === fu.assignedToId)?.name || 'Previous';
      const newAssignee = users.find((u) => u.id === newAssigneeId)?.name || 'New';
      const ownerName = users.find((u) => u.id === reassignment.leadOwnerId)?.name || 'Owner';

      followUpService.reassignFollowUp(followUpId, newAssigneeId, currentUser, lead, followUps).then((updatedFu) => {
        setFollowUps((prev) => prev.map((f) => (f.id === updatedFu.id ? updatedFu : f)));
      });

      logActivity(
        lead.id,
        lead.companyName,
        'Follow-up Reassigned',
        `Follow-up reassigned from ${oldAssignee} to ${newAssignee}. Lead owner remains ${ownerName}.`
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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      noteService
        .createNote({
          id: crypto.randomUUID(),
          leadId,
          authorId: currentUser.id,
          authorName: currentUser.name,
          content: content.trim(),
        }, currentUser, lead, followUps)
        .then((newNote) => {
          setNotes((prev) => [newNote, ...prev]);
        });

      leadService.updateLead(leadId, { lastActivityAt: toUTCISOString() }, currentUser, followUps).then((updatedL) => {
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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      const newStatus = nextStatusAfterConsultation(lead.status);

      if (!nextDate || !nextPurpose) return;

      consultationService
        .createConsultation({
          leadId,
          conductedById: currentUser.id,
          conductedByName: currentUser.name,
          dateTime: toUTCISOString(),
          mode,
          attendees,
          requirementsCaptured: requirements,
          documentsReceived: docs,
          notes: consultationNotes,
          nextFollowUpDate: nextDate,
          nextFollowUpPurpose: nextPurpose,
          nextFollowUpType: mode === 'Call' ? 'Call' : 'Meeting',
        })
        .then(async () => {
          const [nextLeads, nextFus] = await Promise.all([
            leadService.getAllLeads(),
            followUpService.getFollowUps(),
          ]);
          setLeads(nextLeads);
          setFollowUps(nextFus);
        });

      if (consultationNotes.trim()) {
        noteService
          .createNote({
            leadId,
            authorId: currentUser.id,
            authorName: currentUser.name,
            content: `Consultation (${mode}): ${consultationNotes.trim()}`,
          }, currentUser, lead, followUps)
          .then((newNote) => {
            setNotes((prev) => [newNote, ...prev]);
          });
      }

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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      const validation = canCloseLead(reason);
      if (!validation.isValid) return;

      leadService.closeLead(leadId, reason, note, currentUser, followUps).then((updatedL) => {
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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      const validation = canArchiveLead(revisitDate, reason);
      if (!validation.isValid) return;

      leadService.archiveLead(leadId, revisitDate, reason, currentUser, followUps).then((updatedL) => {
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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      const targetStatus = lead.previousStatus || 'New';
      leadService
        .reopenLead(leadId, targetStatus, currentUser, followUps, {
          reason,
          followUpDate,
          followUpPurpose,
        })
        .then((result) => {
          const updatedL = 'lead' in (result as object) ? (result as { lead: Lead }).lead : (result as Lead);
          const newFu =
            result && typeof result === 'object' && 'followUp' in result
              ? (result as { followUp: FollowUp }).followUp
              : undefined;
          setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
          if (newFu) setFollowUps((prev) => [newFu, ...prev]);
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
      if (!canEditLead(currentUser, lead, followUps).allowed) return;

      leadService.updateLead(leadId, { priority, lastActivityAt: toUTCISOString() }, currentUser, followUps).then((updatedL) => {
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

  const updateLeadPipeline = useCallback(
    async (
      leadId: string,
      updates: {
        estimatedFeePaise?: number | null;
        expectedCloseDate?: string | null;
        statutoryDeadline?: string | null;
      }
    ): Promise<{ success: boolean; error?: string }> => {
      const lead = leads.find((l) => l.id === leadId);
      if (!lead) return { success: false, error: 'Lead not found.' };
      if (!canEditLead(currentUser, lead, followUps).allowed) {
        return { success: false, error: 'You cannot edit this lead.' };
      }
      try {
        const updatedL = await leadService.updateLead(leadId, updates, currentUser, followUps);
        setLeads((prev) => prev.map((l) => (l.id === updatedL.id ? updatedL : l)));
        return { success: true };
      } catch (err: unknown) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to update lead',
        };
      }
    },
    [leads, currentUser, followUps]
  );

  // -------------------------------------------------------------
  // CHANGE OWNER & BULK REASSIGN
  // -------------------------------------------------------------
  const applyOwnerChange = useCallback(
    async (
      leadIds: string[],
      newOwnerId: string,
      reason: string,
      movePendingFollowUps: boolean
    ): Promise<{ success: boolean; error?: string }> => {
      const planned = planOwnerChange({
        actor: currentUser,
        leads,
        users,
        followUps,
        leadIds,
        newOwnerId,
        reason,
        movePendingFollowUps,
        nowIso: toUTCISOString(),
      });
      if (!planned.ok) return { success: false, error: planned.error };

      try {
        const result = await leadService.bulkChangeLeadOwner(
          leadIds,
          newOwnerId,
          reason,
          movePendingFollowUps
        );
        setLeads((prev) =>
          prev.map((l) => result.leads.find((r) => r.id === l.id) || l)
        );
        setFollowUps((prev) => {
          const byId = new Map(result.followUps.map((f) => [f.id, f]));
          return prev.map((f) => byId.get(f.id) || f);
        });
        for (const entry of planned.audits) {
          await logActivity(
            entry.leadId,
            entry.leadName,
            entry.action,
            entry.details,
            entry.oldValue,
            entry.newValue
          );
        }
        return { success: true };
      } catch (err: unknown) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Owner change failed',
        };
      }
    },
    [currentUser, leads, users, followUps, logActivity]
  );

  const changeLeadOwner = useCallback(
    async (
      leadId: string,
      newOwnerId: string,
      reason: string,
      movePendingFollowUps = false
    ): Promise<{ success: boolean; error?: string }> => {
      return applyOwnerChange([leadId], newOwnerId, reason, movePendingFollowUps);
    },
    [applyOwnerChange]
  );

  const bulkReassignLeads = useCallback(
    async (
      leadIds: string[],
      newOwnerId: string,
      reason: string,
      movePendingFollowUps = false
    ): Promise<{ success: boolean; error?: string }> => {
      return applyOwnerChange(leadIds, newOwnerId, reason, movePendingFollowUps);
    },
    [applyOwnerChange]
  );

  // -------------------------------------------------------------
  // USER MANAGEMENT (Admin Only)
  // -------------------------------------------------------------
  const addUser = useCallback(
    async (userData: Omit<User, 'id' | 'avatarColor'>): Promise<User> => {
      const planned = planCreateUser(currentUser, userData, users);
      if (!planned.ok) throw new Error(planned.error);

      const colors = [
        'bg-blue-600 text-white',
        'bg-purple-600 text-white',
        'bg-emerald-600 text-white',
        'bg-indigo-600 text-white',
        'bg-teal-600 text-white',
        'bg-amber-600 text-white',
        'bg-rose-600 text-white',
      ];
      const created = await userService.createUser({
        ...planned.draft,
        id: 'temp',
        avatarColor: colors[users.length % colors.length],
      });
      setUsers((prev) => [...prev, created]);
      for (const entry of planned.audits) {
        await logActivity(entry.leadId, entry.leadName, entry.action, entry.details, entry.oldValue, entry.newValue);
      }
      return created;
    },
    [users, currentUser, logActivity]
  );

  const updateUser = useCallback(
    async (userId: string, updates: Partial<User>): Promise<{ success: boolean; error?: string }> => {
      const planned = planUpdateUser(currentUser, users, userId, updates);
      if (!planned.ok) return { success: false, error: planned.error };

      await userService.updateUser(userId, planned.user);
      setUsers((prev) => prev.map((u) => (u.id === userId ? planned.user : u)));
      for (const entry of planned.audits) {
        await logActivity(entry.leadId, entry.leadName, entry.action, entry.details, entry.oldValue, entry.newValue);
      }
      return { success: true };
    },
    [users, currentUser, logActivity]
  );

  const updateNotificationPreferences = useCallback(
    async (prefs: { emailDigest: boolean; emailReminders: boolean }) => {
      const previous = currentUser.notificationPreferences || { emailDigest: true, emailReminders: true };
      const updated = await userService.updateUser(currentUser.id, { notificationPreferences: prefs });
      setUsers((prev) => prev.map((user) => (user.id === updated.id ? updated : user)));
      await logActivity(
        'notification-settings',
        'Notification settings',
        'Notification Preferences',
        `${currentUser.name} updated email preferences.`,
        JSON.stringify(previous),
        JSON.stringify(prefs)
      );
    },
    [currentUser, logActivity]
  );

  const deactivateUser = useCallback(
    async (
      userId: string,
      reassignToUserId?: string
    ): Promise<{ success: boolean; error?: string }> => {
      const planned = planUserDeactivation({
        actor: currentUser,
        users,
        leads,
        followUps,
        userId,
        newOwnerId: reassignToUserId,
        nowIso: toUTCISOString(),
      });
      if (!planned.ok) return { success: false, error: planned.error };

      await userService.commitUserGraph({
        users: planned.users,
        leads: planned.leads,
        followUps: planned.followUps,
        deactivatedUserId: userId,
        reassignToUserId,
      });
      const [nextUsers, nextLeads, nextFollowUps] = await Promise.all([
        userService.getUsers(),
        leadService.getAllLeads(),
        followUpService.getFollowUps(),
      ]);
      setUsers(nextUsers);
      setLeads(nextLeads);
      setFollowUps(nextFollowUps);
      for (const entry of planned.audits) {
        await logActivity(entry.leadId, entry.leadName, entry.action, entry.details, entry.oldValue, entry.newValue);
      }
      return { success: true };
    },
    [users, leads, followUps, currentUser, logActivity]
  );

  const setUserOnLeave = useCallback(
    async (
      userId: string,
      fromDate: string,
      toDate: string,
      backupUserId: string
    ): Promise<{ success: boolean; error?: string }> => {
      const planned = planStartLeave(currentUser, users, userId, fromDate, toDate, backupUserId);
      if (!planned.ok) return { success: false, error: planned.error };

      await userService.updateUser(userId, planned.user);
      const nextUsers = users.map((user) => (user.id === userId ? planned.user : user));
      setUsers(nextUsers);
      for (const entry of planned.audits) {
        await logActivity(entry.leadId, entry.leadName, entry.action, entry.details, entry.oldValue, entry.newValue);
      }
      runReminderEngine(simulatedDate, nextUsers);
      return { success: true };
    },
    [users, currentUser, logActivity, simulatedDate, runReminderEngine]
  );

  const cancelUserLeave = useCallback(
    async (userId: string) => {
      const planned = planEndLeave(currentUser, users, userId);
      if (!planned.ok) return;

      await userService.updateUser(userId, {
        onLeaveFrom: undefined,
        onLeaveTo: undefined,
        backupUserId: undefined,
      });
      const nextUsers = users.map((user) => (user.id === userId ? planned.user : user));
      setUsers(nextUsers);
      for (const entry of planned.audits) {
        await logActivity(entry.leadId, entry.leadName, entry.action, entry.details, entry.oldValue, entry.newValue);
      }
      runReminderEngine(simulatedDate, nextUsers);
    },
    [users, currentUser, logActivity, simulatedDate, runReminderEngine]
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
    }).catch(() => {
      /* keep UI if API fails */
    });
  }, [currentUser]);

  const clearNotification = useCallback((id: string) => {
    notificationService.removeNotification(id).then(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    });
  }, []);

  const commitLeadImport = useCallback(
    async (params: {
      rows: Parameters<typeof buildImportedRecords>[0]['rows'];
      fileName: string;
      fileHash: string;
      includeDuplicates: boolean;
      duplicateReason: string;
      skippedCount: number;
      errorCount: number;
    }) => {
      const nowIso = toUTCISOString();
      const built = buildImportedRecords({
        rows: params.rows,
        actor: currentUser,
        fileName: params.fileName,
        nowIso,
        includeDuplicates: params.includeDuplicates,
        duplicateReason: params.duplicateReason,
        nextIds: () => crypto.randomUUID(),
      });
      if (built.error) return { success: false, error: built.error };

      const createdLeads: Lead[] = [];
      const createdFollowUps: FollowUp[] = [];
      const idMap = new Map<string, string>();

      for (const lead of built.leads) {
        const created = await leadService.createLead({
          companyName: lead.companyName,
          contactPerson: lead.contactPerson,
          mobile: lead.mobile,
          email: lead.email,
          pan: lead.pan,
          city: lead.city,
          source: lead.source,
          referredBy: lead.referredBy,
          services: lead.services,
          priority: lead.priority,
          status: 'New',
          ownerId: lead.ownerId,
          createdById: currentUser.id,
        });
        idMap.set(lead.id, created.id);
        createdLeads.push(created);
      }

      for (const fu of built.followUps) {
        const newLeadId = idMap.get(fu.leadId) || fu.leadId;
        const createdFu = await followUpService.createFollowUp({
          leadId: newLeadId,
          dueDate: fu.dueDate,
          dueTime: fu.dueTime,
          type: fu.type,
          purpose: fu.purpose,
          assignedToId: fu.assignedToId,
          createdById: currentUser.id,
          snoozeCount: 0,
        });
        createdFollowUps.push(createdFu);
      }

      const summary = {
        leadId: 'import-history',
        leadName: params.fileName,
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Lead Import',
        details: `Imported ${createdLeads.length}, skipped ${params.skippedCount}, errors ${params.errorCount} from ${params.fileName}`,
      };
      const logs = await activityLogService.createActivityLogsBatch([
        summary,
        ...built.logs.map((l) => ({
          ...l,
          leadId: idMap.get(l.leadId) || l.leadId,
        })),
      ]);
      const history = await importHistoryService.addImportHistory({
        id: crypto.randomUUID(),
        fileName: params.fileName,
        fileHash: params.fileHash,
        userId: currentUser.id,
        userName: currentUser.name,
        importedAt: nowIso,
        importedCount: createdLeads.length,
        skippedCount: params.skippedCount,
        errorCount: params.errorCount,
      });

      setLeads((prev) => [...createdLeads, ...prev]);
      setFollowUps((prev) => [...createdFollowUps, ...prev]);
      setActivityLogs(logs);
      setImportHistory(history);
      return { success: true, imported: createdLeads.length };
    },
    [currentUser, leads, followUps]
  );

  const logExport = useCallback(
    async (what: string, rowCount: number) => {
      const log = await activityLogService.createActivityLog({
        leadId: 'export',
        leadName: what,
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'Export',
        details: `Exported ${rowCount} ${what}`,
      });
      setActivityLogs((prev) => [log, ...prev]);
    },
    [currentUser]
  );

  const visibleLeads = useMemo(
    () => getVisibleLeads(currentUser, leads, settings),
    [currentUser, leads, settings]
  );

  const overdueCount = useMemo(() => {
    return followUps.filter((f) => {
      if (f.status !== 'Pending') return false;
      const lead = visibleLeads.find((l) => l.id === f.leadId);
      if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return false;
      if (currentUser.role !== 'admin' && f.assignedToId !== currentUser.id && lead.ownerId !== currentUser.id) return false;
      return f.dueDate < simulatedDate;
    }).length;
  }, [followUps, visibleLeads, simulatedDate, currentUser]);

  const dueTodayCount = useMemo(() => {
    return followUps.filter((f) => {
      if (f.status !== 'Pending') return false;
      const lead = visibleLeads.find((l) => l.id === f.leadId);
      if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return false;
      if (currentUser.role !== 'admin' && f.assignedToId !== currentUser.id && lead.ownerId !== currentUser.id) return false;
      return f.dueDate === simulatedDate;
    }).length;
  }, [followUps, visibleLeads, simulatedDate, currentUser]);

  const noNextStepCount = useMemo(() => {
    return visibleLeads.filter((lead) => {
      if (currentUser.role !== 'admin' && lead.ownerId !== currentUser.id) return false;
      return domainCheckNoNextStep(lead, followUps);
    }).length;
  }, [visibleLeads, followUps, currentUser]);

  const staleCount = useMemo(() => {
    return visibleLeads.filter((lead) => {
      if (currentUser.role !== 'admin' && lead.ownerId !== currentUser.id) return false;
      return domainIsLeadStale(lead, simulatedDate, settings.staleLimits);
    }).length;
  }, [visibleLeads, simulatedDate, currentUser, settings.staleLimits]);

  return (
    <AppContext.Provider
      value={{
        users,
        currentUser,
        setCurrentUser,
        authStatus,
        login,
        logout,
        simulatedDate,
        simulatedTime,
        setSimulatedDate,
        setSimulatedTime,
        lastJobSummary,
        advanceSimulatedDays,
        resetSimulatedDate,
        resetAllData,

        settings,
        updateSettings,
        resetSettings,

        leads,
        visibleLeads,
        followUps,
        notes,
        notifications,
        emailOutbox,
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
        updateLeadPipeline,

        changeLeadOwner,
        bulkReassignLeads,

        addUser,
        updateUser,
        deactivateUser,
        setUserOnLeave,
        cancelUserLeave,
        updateNotificationPreferences,

        importHistory,
        commitLeadImport,
        logExport,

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
