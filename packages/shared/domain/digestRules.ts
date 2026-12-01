/**
 * Morning digest, meeting reminders, quiet hours, and email choices.
 * Pure functions. runReminderJob is the only caller that assembles a run.
 */

import { SYSTEM_USER } from '../config/appConfig';
import {
  AppSettings,
  EmailOutboxRecord,
  FollowUp,
  Lead,
  Notification,
  NotificationType,
  User,
} from '../types';
import { isUserOnLeave, isWorkingDay } from '../utils/dateUtils';
import { getVisibleLeads } from './accessRules';
import { buildReminderEmailBody, buildReminderEmailSubject } from './emailCopy';
import { checkNoNextStep, isLeadStale } from './leadRules';
import { reminderCopy } from './reminderCopy';
import { resolveReminderRecipient } from './userRules';

export interface DigestCounts {
  overdue: number;
  dueToday: number;
  meetingsToday: number;
  noNextStep: number;
  stale: number;
}

export interface NotificationPreferences {
  emailDigest: boolean;
  emailReminders: boolean;
}

const ESCALATION_TYPES: NotificationType[] = ['overdue_3d_owner', 'overdue_7d_admin'];

export const LOCKED_CHANNEL_NOTE =
  'In-app alerts stay on. Escalation emails stay on. Those cannot be turned off.';

export function preferencesOf(user: User): NotificationPreferences {
  return {
    emailDigest: user.notificationPreferences?.emailDigest !== false,
    emailReminders: user.notificationPreferences?.emailReminders !== false,
  };
}

export function isEscalationNotification(type: NotificationType): boolean {
  return ESCALATION_TYPES.includes(type);
}

export function shouldSendEmail(type: NotificationType, user: User): boolean {
  if (isEscalationNotification(type)) return true;
  const prefs = preferencesOf(user);
  if (type === 'morning_digest') return prefs.emailDigest;
  return prefs.emailReminders;
}

export function minutesOf(time: string): number {
  const [hour, minute] = time.slice(0, 5).split(':').map((part) => Number(part));
  if (Number.isNaN(hour) || Number.isNaN(minute)) return 0;
  return hour * 60 + minute;
}

/** Quiet hours can cross midnight. 20:00?08:00 holds 20:00 through 07:59. */
export function isQuietHours(time: string, start = '20:00', end = '08:00'): boolean {
  const now = minutesOf(time);
  const from = minutesOf(start);
  const to = minutesOf(end);
  if (from === to) return false;
  if (from > to) return now >= from || now < to;
  return now >= from && now < to;
}

export function digestCountsFor(
  user: User,
  leads: Lead[],
  followUps: FollowUp[],
  settings: AppSettings,
  today: string
): DigestCounts {
  const visible = getVisibleLeads(user, leads, settings);
  const visibleIds = new Set(visible.map((lead) => lead.id));
  const openLead = (lead: Lead | undefined): lead is Lead => {
    if (!lead) return false;
    return lead.status !== 'Closed' && lead.status !== 'Archived' && lead.status !== 'Converted';
  };

  const pending = followUps.filter((item) => {
    if (item.status !== 'Pending') return false;
    const lead = leads.find((row) => row.id === item.leadId);
    if (!openLead(lead)) return false;
    return visibleIds.has(lead.id);
  });

  return {
    overdue: pending.filter((item) => item.dueDate < today).length,
    dueToday: pending.filter((item) => item.dueDate === today && item.type !== 'Meeting').length,
    meetingsToday: pending.filter((item) => item.dueDate === today && item.type === 'Meeting').length,
    noNextStep: visible.filter((lead) => checkNoNextStep(lead, followUps)).length,
    stale: visible.filter((lead) => isLeadStale(lead, today, settings.staleLimits)).length,
  };
}

export function countsAreEmpty(counts: DigestCounts): boolean {
  return counts.overdue + counts.dueToday + counts.meetingsToday + counts.noNextStep + counts.stale === 0;
}

function digestLeadHighlights(
  user: User,
  leads: Lead[],
  followUps: FollowUp[],
  settings: AppSettings,
  today: string,
  limit = 5
): string[] {
  const visible = getVisibleLeads(user, leads, settings);
  const visibleIds = new Set(visible.map((lead) => lead.id));
  const openLead = (lead: Lead | undefined): lead is Lead =>
    !!lead &&
    lead.status !== 'Closed' &&
    lead.status !== 'Archived' &&
    lead.status !== 'Converted';

  const pending = followUps.filter((item) => {
    if (item.status !== 'Pending') return false;
    const lead = leads.find((row) => row.id === item.leadId);
    return openLead(lead) && visibleIds.has(lead.id);
  });

  const lines: string[] = [];
  for (const item of pending) {
    if (lines.length >= limit) break;
    const lead = leads.find((row) => row.id === item.leadId);
    if (!lead) continue;
    const when =
      item.dueDate < today
        ? 'overdue'
        : item.dueDate === today
          ? item.type === 'Meeting'
            ? 'meeting today'
            : 'due today'
          : '';
    if (!when) continue;
    lines.push(`- ${lead.companyName}: ${item.type} (${when})`);
  }
  return lines;
}

function sectionText(
  title: string,
  counts: DigestCounts,
  highlights: string[] = []
): string {
  const lines = [
    title,
    `Pending beyond due date: ${counts.overdue}`,
    `Scheduled for today: ${counts.dueToday}`,
    `Meetings today: ${counts.meetingsToday}`,
    `Awaiting a next step: ${counts.noNextStep}`,
    `Quiet opportunities: ${counts.stale}`,
  ];
  if (highlights.length > 0) {
    lines.push('Focus list:', ...highlights);
  }
  return lines.join('\n');
}

function firmOverdueLines(leads: Lead[], followUps: FollowUp[], users: User[], today: string): string[] {
  return users
    .filter((user) => user.role === 'consultant' && user.active && user.id !== SYSTEM_USER.id)
    .map((user) => {
      const count = followUps.filter((item) => {
        if (item.status !== 'Pending' || item.assignedToId !== user.id || item.dueDate >= today) return false;
        const lead = leads.find((row) => row.id === item.leadId);
        return lead && lead.status !== 'Closed' && lead.status !== 'Archived' && lead.status !== 'Converted';
      }).length;
      return count > 0 ? `${user.name}: ${count}` : '';
    })
    .filter(Boolean);
}

function alreadySent(
  existing: Notification[],
  userId: string,
  type: NotificationType,
  today: string,
  followUpId?: string,
  leadId?: string
): boolean {
  return existing.some((item) => {
    if (item.userId !== userId || item.type !== type) return false;
    if ((item.createdAt || '').slice(0, 10) !== today) return false;
    if (followUpId && item.followUpId !== followUpId) return false;
    if (leadId && item.leadId !== leadId) return false;
    return true;
  });
}

export function buildMorningDigests(input: {
  users: User[];
  leads: Lead[];
  followUps: FollowUp[];
  settings: AppSettings;
  today: string;
  nowTime: string;
  existingNotifications: Notification[];
}): Notification[] {
  const digestTime = input.settings.reminderTimes.morningDigestTime || '09:00';
  if (minutesOf(input.nowTime) < minutesOf(digestTime)) return [];
  if (!isWorkingDay(input.today, input.settings.workingDays, input.settings.holidays)) return [];

  const createdAt = `${input.today}T${input.nowTime}:00.000Z`;
  const notes: Notification[] = [];

  input.users
    .filter((user) => user.active && user.id !== SYSTEM_USER.id && !isUserOnLeave(user, input.today))
    .forEach((user) => {
      // Digest is per user+day (no lead). Do not pass a fake leadId — 'today' is not a UUID and breaks DB insert/dedupe.
      if (alreadySent(input.existingNotifications, user.id, 'morning_digest', input.today)) return;
      if (notes.some((item) => item.userId === user.id && item.type === 'morning_digest')) return;

      const own = digestCountsFor(user, input.leads, input.followUps, input.settings, input.today);
      const covering = input.users
        .filter((person) => person.backupUserId === user.id && isUserOnLeave(person, input.today))
        .map((person) => ({
          name: person.name,
          counts: digestCountsFor(person, input.leads, input.followUps, input.settings, input.today),
          highlights: digestLeadHighlights(
            person,
            input.leads,
            input.followUps,
            input.settings,
            input.today
          ),
        }))
        .filter((section) => !countsAreEmpty(section.counts));

      const firmLines = user.role === 'admin'
        ? firmOverdueLines(getVisibleLeads(user, input.leads, input.settings), input.followUps, input.users, input.today)
        : [];

      if (countsAreEmpty(own) && covering.length === 0 && firmLines.length === 0) return;

      const ownHighlights = digestLeadHighlights(
        user,
        input.leads,
        input.followUps,
        input.settings,
        input.today
      );
      const parts = [sectionText('Your work', own, ownHighlights)];
      covering.forEach((section) =>
        parts.push(sectionText(`Covering for ${section.name}`, section.counts, section.highlights))
      );
      if (firmLines.length > 0) {
        parts.push(['Team summary — pending beyond due date', ...firmLines].join('\n'));
      }
      parts.push(
        'When you have a moment, open Today to review and log outcomes. There is no need to force-close any opportunity — simply keep the next conversation planned.'
      );

      notes.push({
        id: crypto.randomUUID(),
        userId: user.id,
        type: 'morning_digest',
        title: 'Your morning pre-sales briefing',
        message: parts.join('\n\n'),
        leadId: '',
        leadName: '',
        createdAt,
        read: false,
        severity: 'info',
      });
    });

  return notes;
}

export function buildMeetingReminders(input: {
  users: User[];
  leads: Lead[];
  followUps: FollowUp[];
  settings: AppSettings;
  today: string;
  nowTime: string;
  existingNotifications: Notification[];
}): Notification[] {
  const leadMinutes = input.settings.reminderTimes.meetingReminderMinutes ?? 60;
  const now = minutesOf(input.nowTime);
  const createdAt = `${input.today}T${input.nowTime}:00.000Z`;
  const notes: Notification[] = [];

  input.followUps.forEach((followUp) => {
    if (followUp.status !== 'Pending' || followUp.type !== 'Meeting' || followUp.dueDate !== input.today) return;
    const lead = input.leads.find((row) => row.id === followUp.leadId);
    if (!lead || lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') return;

    const due = minutesOf(followUp.dueTime || input.settings.reminderTimes.defaultFollowUpTime || '11:00');
    const remindAt = due - leadMinutes;
    if (now < remindAt || now >= due) return;

    const { userId: recipientId, coveringName } = resolveReminderRecipient(input.users, followUp.assignedToId, input.today);
    if (alreadySent(input.existingNotifications, recipientId, 'meeting_reminder', input.today, followUp.id, lead.id)) return;
    if (notes.some((item) => item.followUpId === followUp.id && item.userId === recipientId)) return;

    const copy = reminderCopy.meetingSoon({
      coveringName,
      companyName: lead.companyName,
      dueTime: followUp.dueTime || input.settings.reminderTimes.defaultFollowUpTime || '11:00',
      purpose: followUp.purpose,
      minutes: leadMinutes,
    });
    notes.push({
      id: crypto.randomUUID(),
      userId: recipientId,
      type: 'meeting_reminder',
      title: copy.title,
      message: copy.message,
      leadId: lead.id,
      leadName: lead.companyName,
      followUpId: followUp.id,
      createdAt,
      read: false,
      severity: 'info',
    });
  });

  return notes;
}

export function applyQuietHours(
  notifications: Notification[],
  nowTime: string,
  settings: AppSettings
): Notification[] {
  const start = settings.reminderTimes.quietHoursStart || '20:00';
  const end = settings.reminderTimes.quietHoursEnd || '08:00';
  if (!isQuietHours(nowTime, start, end)) return notifications;
  return notifications.filter((item) => isEscalationNotification(item.type));
}

export function emailsForNotifications(
  notifications: Notification[],
  users: User[],
  options: {
    appBaseUrl?: string;
    leads?: Lead[];
    followUps?: FollowUp[];
    firmName?: string;
  } = {}
): Omit<EmailOutboxRecord, 'id' | 'status' | 'createdAt'>[] {
  return notifications.flatMap((item) => {
    const user = users.find((row) => row.id === item.userId);
    if (!user || !user.email || !shouldSendEmail(item.type, user)) return [];
    const ctx = {
      appBaseUrl: options.appBaseUrl,
      leads: options.leads,
      followUps: options.followUps,
      firmName: options.firmName,
    };
    return [{
      to: user.email,
      subject: buildReminderEmailSubject(item, ctx),
      body: buildReminderEmailBody(item, user, ctx),
      relatedType: item.type,
      relatedId: item.followUpId || item.leadId || item.type,
      userId: user.id,
    }];
  });
}
