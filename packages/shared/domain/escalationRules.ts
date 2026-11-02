import { EmailOutboxRecord, FollowUp, Lead, User, Notification, AppSettings, Holiday } from '../types';
import { APP_CONFIG, DEFAULT_APP_SETTINGS, SYSTEM_USER } from '../config/appConfig';
import { countWorkingDaysOverdue, toUTCISOString } from '../utils/dateUtils';
import { isLeadStale, shouldReactivateArchivedLead, checkNoNextStep } from './leadRules';
import { resolveReminderRecipient } from './userRules';
import {
  applyQuietHours,
  buildMeetingReminders,
  buildMorningDigests,
  emailsForNotifications,
} from './digestRules';

export interface EscalationEvaluationResult {
  notifications: Notification[];
  emails: Omit<EmailOutboxRecord, 'id' | 'status' | 'createdAt'>[];
  reopenedLeadIds: string[];
  reopenedLeadStatuses: Record<string, Lead['status']>;
  staleLeadIdsNotified: string[];
  noNextStepLeadIds: string[];
}

/**
 * Calculates working days overdue and escalation level based on:
 * - fu.dueDate AND fu.dueTime (Bug 3)
 * - Working days configured in firm settings (skip Sundays and holidays) (Bug 3)
 * - Escalation days:
 *     assigneeReminderDays (default 1): Assignee gets reminder every day overdue
 *     ownerEscalationDays (default 3): Owner is added at >= 3 working days
 *     adminEscalationDays (default 7): Admin is added at >= 7 working days
 */
export function calculateWorkingDaysEscalationLevel(
  dueDate: string,
  dueTime: string | undefined,
  currentDateStr: string,
  currentTimeStr: string | undefined,
  workingDays: number[],
  holidays: (Holiday | string)[],
  escalationConfig = DEFAULT_APP_SETTINGS.escalationDays
): {
  workingDaysOverdue: number;
  isDueToday: boolean;
  shouldRemindAssignee: boolean;
  shouldEscalateToOwner: boolean;
  shouldEscalateToAdmin: boolean;
} {
  const workingDaysOverdue = countWorkingDaysOverdue(
    dueDate,
    dueTime || '11:00',
    currentDateStr,
    currentTimeStr || '18:00',
    workingDays,
    holidays
  );

  const isDueToday = dueDate === currentDateStr.slice(0, 10);

  const assigneeLimit = escalationConfig.assigneeReminderDays ?? 1;
  const ownerLimit = escalationConfig.ownerEscalationDays ?? 3;
  const adminLimit = escalationConfig.adminEscalationDays ?? 7;

  return {
    workingDaysOverdue,
    isDueToday,
    shouldRemindAssignee: workingDaysOverdue >= assigneeLimit,
    shouldEscalateToOwner: workingDaysOverdue >= ownerLimit,
    shouldEscalateToAdmin: workingDaysOverdue >= adminLimit,
  };
}

/**
 * Helper to determine single escalation status string for UI display.
 */
export function getFollowUpEscalationTier(
  dueDate: string,
  dueTime: string | undefined,
  currentDateStr: string,
  currentTimeStr: string | undefined,
  workingDays: number[],
  holidays: (Holiday | string)[],
  escalationConfig = DEFAULT_APP_SETTINGS.escalationDays
): { daysOverdue: number; level: 'none' | 'due_today' | 'assignee_reminder' | 'owner_escalation' | 'partner_escalation' } {
  const result = calculateWorkingDaysEscalationLevel(
    dueDate,
    dueTime,
    currentDateStr,
    currentTimeStr,
    workingDays,
    holidays,
    escalationConfig
  );

  if (result.isDueToday) {
    return { daysOverdue: 0, level: 'due_today' as const };
  } else if (result.shouldEscalateToAdmin) {
    return { daysOverdue: result.workingDaysOverdue, level: 'partner_escalation' as const };
  } else if (result.shouldEscalateToOwner) {
    return { daysOverdue: result.workingDaysOverdue, level: 'owner_escalation' as const };
  } else if (result.shouldRemindAssignee) {
    return { daysOverdue: result.workingDaysOverdue, level: 'assignee_reminder' as const };
  }

  return { daysOverdue: result.workingDaysOverdue, level: 'none' as const };
}

/**
 * Rule GR-08: Reminders must stop immediately once a follow-up is marked done or cancelled.
 */
export function filterActiveNotifications(
  notifications: Notification[],
  completedOrCancelledFollowUpId: string
): Notification[] {
  return notifications.filter((n) => n.followUpId !== completedOrCancelledFollowUpId);
}

/**
 * Pure evaluation function for the reminder, escalation, and stale safety engine.
 * Enforces:
 * 1. Admin lookup by role (role === 'admin' and not 'system') (Bug 2).
 * 2. Working days overdue counting (skip Sundays and holidays) (Bug 3).
 * 3. Daily reminder to assignee, owner added at 3 days, all admins added at 7 days (Bug 3).
 * 4. Never sends duplicate notification for the same user + followUp/lead + type on the same date (Bug 3).
 * 5. Reopening archived leads restores previousStatus (Bug 5).
 * 6. Generates stale_lead notification to owner once per lead until new activity happens (Bug 6).
 * 7. While user is on leave, notifications route to backup user, labelled "Covering for <name>".
 */
export function evaluateRemindersAndEscalations(
  followUps: FollowUp[],
  leads: Lead[],
  currentDateStr: string,
  users: User[],
  settingsInput?: Partial<AppSettings> | typeof APP_CONFIG,
  existingNotifications: Notification[] = [],
  currentTimeStr = '18:00'
): EscalationEvaluationResult {
  const settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    ...(settingsInput as any),
  };

  const workingDays = settings.workingDays || APP_CONFIG.workingDays;
  const holidays = settings.holidays || APP_CONFIG.holidays;
  const escalationDays = settings.escalationDays || DEFAULT_APP_SETTINGS.escalationDays;
  const staleLimits = settings.staleLimits || DEFAULT_APP_SETTINGS.staleLimits;
  const defaultFollowUpTime = settings.reminderTimes?.defaultFollowUpTime || '11:00';

  const newNotifs: Notification[] = [];
  const reopenedLeadIds: string[] = [];
  const reopenedLeadStatuses: Record<string, Lead['status']> = {};
  const staleLeadIdsNotified: string[] = [];
  const noNextStepLeadIds: string[] = [];

  // Consistent ISO timestamp matching the evaluated date
  const nowIso = currentDateStr
    ? currentDateStr.includes('T')
      ? currentDateStr
      : `${currentDateStr.slice(0, 10)}T${currentTimeStr || '12:00'}:00.000Z`
    : toUTCISOString();

  // Find all real admin users dynamically by role (Bug 2)
  const adminUsers = users.filter((u) => u.role === 'admin' && u.id !== SYSTEM_USER.id);
  const fallbackAdmins = adminUsers.length > 0 ? adminUsers : users.filter((u) => u.role === 'admin');

  // Check if a user is currently on leave and has a backup user
  const getRecipient = (targetUserId: string): { userId: string; coveringName?: string } => {
    return resolveReminderRecipient(users, targetUserId, currentDateStr.slice(0, 10));
  };

  // Helper: check if notification already exists for target user + followUp/lead + type on this simulated date
  const isDuplicateNotification = (
    userId: string,
    type: Notification['type'],
    followUpId?: string,
    leadId?: string
  ): boolean => {
    const datePrefix = currentDateStr.slice(0, 10);
    // Check against existing in-store notifications
    const existsInHistory = existingNotifications.some((n) => {
      const matchDate = (n.createdAt || '').slice(0, 10) === datePrefix;
      const matchUser = n.userId === userId;
      const matchType = n.type === type;
      const matchFu = followUpId ? n.followUpId === followUpId : true;
      const matchLead = leadId ? n.leadId === leadId : true;
      return matchDate && matchUser && matchType && matchFu && matchLead;
    });

    if (existsInHistory) return true;

    // Check against batch of new notifications generated in this run
    return newNotifs.some((n) => {
      const matchDate = (n.createdAt || '').slice(0, 10) === datePrefix;
      const matchUser = n.userId === userId;
      const matchType = n.type === type;
      const matchFu = followUpId ? n.followUpId === followUpId : true;
      const matchLead = leadId ? n.leadId === leadId : true;
      return matchDate && matchUser && matchType && matchFu && matchLead;
    });
  };

  // 1. Safety Net: Check Archived leads that reached revisit date (Rule F10 & Bug 5)
  leads.forEach((lead) => {
    if (shouldReactivateArchivedLead(lead, currentDateStr)) {
      reopenedLeadIds.push(lead.id);
      const restoredStatus = lead.previousStatus || 'New';
      reopenedLeadStatuses[lead.id] = restoredStatus;

      const { userId: recipientId, coveringName } = getRecipient(lead.ownerId);
      const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

      if (!isDuplicateNotification(recipientId, 'revisit_reached', undefined, lead.id)) {
        newNotifs.push({
          id: crypto.randomUUID(),
          userId: recipientId,
          type: 'revisit_reached',
          title: `${titlePrefix}Archived Lead Revisit Due`,
          message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}Lead "${lead.companyName}" reached its revisit date (${lead.archiveRevisitDate}) and has been restored to ${restoredStatus}.`,
          leadId: lead.id,
          leadName: lead.companyName,
          createdAt: nowIso,
          read: false,
          severity: 'warning',
        });
      }
    }
  });

  // 2. Check Stale Leads: notify owner once per lead until new activity happens (Bug 6)
  leads.forEach((lead) => {
    if (lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') {
      return;
    }

    if (isLeadStale(lead, currentDateStr, staleLimits)) {
      const lastActivityTime = new Date(lead.lastActivityAt || lead.createdAt).getTime();
      const lastStaleNotifTime = lead.staleNotificationSentAt
        ? new Date(lead.staleNotificationSentAt).getTime()
        : 0;

      // Only notify if no stale notification was sent since last activity
      if (lastStaleNotifTime < lastActivityTime) {
        const { userId: recipientId, coveringName } = getRecipient(lead.ownerId);
        const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

        if (!isDuplicateNotification(recipientId, 'stale_lead', undefined, lead.id)) {
          const limitDays = staleLimits[lead.priority] ?? 7;
          newNotifs.push({
            id: crypto.randomUUID(),
            userId: recipientId,
            type: 'stale_lead',
            title: `${titlePrefix}Stale Lead Alert (${lead.priority}): ${limitDays} Days Inactive`,
            message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}Lead "${lead.companyName}" has had no activity for over ${limitDays} days (${lead.priority} SLA limit). Please contact client or update next steps.`,
            leadId: lead.id,
            leadName: lead.companyName,
            createdAt: nowIso,
            read: false,
            severity: 'warning',
          });
          staleLeadIdsNotified.push(lead.id);
        }
      }
    }
  });

  // 3. Evaluate pending follow-ups using Due Date + Time and Working Days (Bug 2 & Bug 3)
  followUps.forEach((fu) => {
    if (fu.status !== 'Pending') return;

    const lead = leads.find((l) => l.id === fu.leadId);
    if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') {
      return;
    }

    const {
      workingDaysOverdue,
      isDueToday,
      shouldRemindAssignee,
      shouldEscalateToOwner,
      shouldEscalateToAdmin,
    } = calculateWorkingDaysEscalationLevel(
      fu.dueDate,
      fu.dueTime,
      currentDateStr,
      currentTimeStr,
      workingDays,
      holidays,
      escalationDays
    );

    // Due today check
    if (isDueToday && workingDaysOverdue === 0) {
      const { userId: recipientId, coveringName } = getRecipient(fu.assignedToId);
      const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

      if (!isDuplicateNotification(recipientId, 'due_today', fu.id, lead.id)) {
        newNotifs.push({
          id: crypto.randomUUID(),
          userId: recipientId,
          type: 'due_today',
          title: `${titlePrefix}Follow-up Due Today`,
          message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}${fu.type} for "${lead.companyName}" due today at ${fu.dueTime || defaultFollowUpTime}. Purpose: ${fu.purpose}`,
          leadId: lead.id,
          leadName: lead.companyName,
          followUpId: fu.id,
          createdAt: nowIso,
          read: false,
          severity: 'info',
        });
      }
    }

    // While overdue:
    if (workingDaysOverdue >= 1) {
      // (a) Assignee reminder every day it is overdue
      if (shouldRemindAssignee) {
        const { userId: recipientId, coveringName } = getRecipient(fu.assignedToId);
        const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

        if (!isDuplicateNotification(recipientId, 'overdue_1d', fu.id, lead.id)) {
          newNotifs.push({
            id: crypto.randomUUID(),
            userId: recipientId,
            type: 'overdue_1d',
            title: `${titlePrefix}Follow-up Overdue: ${workingDaysOverdue} Working Day(s)`,
            message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}Your scheduled follow-up with "${lead.companyName}" was due on ${fu.dueDate} (${workingDaysOverdue} working days overdue). Please take action immediately.`,
            leadId: lead.id,
            leadName: lead.companyName,
            followUpId: fu.id,
            createdAt: nowIso,
            read: false,
            severity: 'warning',
          });
        }
      }

      // (b) Owner is added at 3 days (or configured ownerEscalationDays)
      if (shouldEscalateToOwner) {
        const { userId: recipientId, coveringName } = getRecipient(lead.ownerId);
        const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

        if (!isDuplicateNotification(recipientId, 'overdue_3d_owner', fu.id, lead.id)) {
          const assigneeName = users.find((u) => u.id === fu.assignedToId)?.name || 'Assignee';
          newNotifs.push({
            id: crypto.randomUUID(),
            userId: recipientId,
            type: 'overdue_3d_owner',
            title: `${titlePrefix}Lead Owner Escalation: ${workingDaysOverdue} Working Days Overdue`,
            message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}Follow-up for your lead "${lead.companyName}" is ${workingDaysOverdue} working days overdue! (Assigned to: ${assigneeName}).`,
            leadId: lead.id,
            leadName: lead.companyName,
            followUpId: fu.id,
            createdAt: nowIso,
            read: false,
            severity: 'warning',
          });
        }
      }

      // (c) All admins are added at 7 days (or configured adminEscalationDays) (Bug 2 & 3)
      if (shouldEscalateToAdmin) {
        const ownerName = users.find((u) => u.id === lead.ownerId)?.name || 'Owner';
        const assigneeName = users.find((u) => u.id === fu.assignedToId)?.name || 'Assignee';

        fallbackAdmins.forEach((admin) => {
          const { userId: recipientId, coveringName } = getRecipient(admin.id);
          const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

          if (!isDuplicateNotification(recipientId, 'overdue_7d_admin', fu.id, lead.id)) {
            newNotifs.push({
              id: crypto.randomUUID(),
              userId: recipientId,
              type: 'overdue_7d_admin',
              title: `${titlePrefix}PARTNER / ADMIN ESCALATION: ${workingDaysOverdue} Working Days Overdue!`,
              message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}CRITICAL: Lead "${lead.companyName}" has had no follow-up for ${workingDaysOverdue} working days! Owner: ${ownerName}, Assignee: ${assigneeName}. Partner intervention required.`,
              leadId: lead.id,
              leadName: lead.companyName,
              followUpId: fu.id,
              createdAt: nowIso,
              read: false,
              severity: 'urgent',
            });
          }
        });
      }
    }
  });

  // 4. Safety Net Rule GR-01: Check for open leads with no pending follow-up
  leads.forEach((lead) => {
    if (checkNoNextStep(lead, followUps)) {
      noNextStepLeadIds.push(lead.id);
      const { userId: recipientId, coveringName } = getRecipient(lead.ownerId);
      const titlePrefix = coveringName ? `[Covering for ${coveringName}] ` : '';

      if (!isDuplicateNotification(recipientId, 'no_next_step', undefined, lead.id)) {
        newNotifs.push({
          id: crypto.randomUUID(),
          userId: recipientId,
          type: 'no_next_step',
          title: `${titlePrefix}CRITICAL SAFETY NET: No Next Step Scheduled!`,
          message: `${coveringName ? `(Covering for ${coveringName}) ` : ''}Lead "${lead.companyName}" is open but has NO pending follow-up. Rule GR-01 requires every open lead to have an active next step.`,
          leadId: lead.id,
          leadName: lead.companyName,
          createdAt: nowIso,
          read: false,
          severity: 'urgent',
        });
      }
    }
  });

  return {
    notifications: newNotifs,
    emails: [],
    reopenedLeadIds,
    reopenedLeadStatuses,
    staleLeadIdsNotified,
    noNextStepLeadIds,
  };
}

/** Reminder job. Pass the same "now" twice and the second run adds nothing. */
export function runReminderJob(
  followUps: FollowUp[],
  leads: Lead[],
  currentDateStr: string,
  users: User[],
  settingsInput?: Partial<AppSettings> | typeof APP_CONFIG,
  existingNotifications: Notification[] = [],
  currentTimeStr = '18:00'
): EscalationEvaluationResult {
  const settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    ...(settingsInput as AppSettings),
    reminderTimes: {
      ...DEFAULT_APP_SETTINGS.reminderTimes,
      ...((settingsInput as AppSettings | undefined)?.reminderTimes || {}),
    },
  };
  const today = currentDateStr.slice(0, 10);
  const base = evaluateRemindersAndEscalations(
    followUps,
    leads,
    currentDateStr,
    users,
    settings,
    existingNotifications,
    currentTimeStr
  );

  const extra = [
    ...buildMorningDigests({
      users,
      leads,
      followUps,
      settings,
      today,
      nowTime: currentTimeStr,
      existingNotifications: [...existingNotifications, ...base.notifications],
    }),
    ...buildMeetingReminders({
      users,
      leads,
      followUps,
      settings,
      today,
      nowTime: currentTimeStr,
      existingNotifications: [...existingNotifications, ...base.notifications],
    }),
  ];

  const notifications = applyQuietHours([...base.notifications, ...extra], currentTimeStr, settings);
  return {
    ...base,
    notifications,
    emails: emailsForNotifications(notifications, users),
  };
}
