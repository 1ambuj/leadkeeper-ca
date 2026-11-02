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
import { checkNoNextStep, isLeadStale } from './leadRules';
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

function sectionText(title: string, counts: DigestCounts): string {
  return [
    title,
    `Overdue follow-ups: ${counts.overdue}`,
    `Due today: ${counts.dueToday}`,
    `Meetings today: ${counts.meetingsToday}`,
    `Leads with no next step: ${counts.noNextStep}`,
    `Stale leads: ${counts.stale}`,
  ].join('\n');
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
      if (alreadySent(input.existingNotifications, user.id, 'morning_digest', input.today, undefined, 'today')) return;
      if (notes.some((item) => item.userId === user.id && item.type === 'morning_digest')) return;

      const own = digestCountsFor(user, input.leads, input.followUps, input.settings, input.today);
      const covering = input.users
        .filter((person) => person.backupUserId === user.id && isUserOnLeave(person, input.today))
        .map((person) => ({
          name: person.name,
          counts: digestCountsFor(person, input.leads, input.followUps, input.settings, input.today),
        }))
        .filter((section) => !countsAreEmpty(section.counts));

      const firmLines = user.role === 'admin'
        ? firmOverdueLines(getVisibleLeads(user, input.leads, input.settings), input.followUps, input.users, input.today)
        : [];

      if (countsAreEmpty(own) && covering.length === 0 && firmLines.length === 0) return;

      const parts = [sectionText('Your work', own)];
      covering.forEach((section) => parts.push(sectionText(`Covering for ${section.name}`, section.counts)));
      if (firmLines.length > 0) {
        parts.push(['Firm overdue by consultant', ...firmLines].join('\n'));
      }
      parts.push('Open the Today screen.');

      notes.push({
        id: crypto.randomUUID(),
        userId: user.id,
        type: 'morning_digest',
        title: 'Morning digest',
        message: parts.join('\n\n'),
        leadId: 'today',
        leadName: 'Today',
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

    const prefix = coveringName ? `Covering for ${coveringName}. ` : '';
    notes.push({
      id: crypto.randomUUID(),
      userId: recipientId,
      type: 'meeting_reminder',
      title: coveringName ? `Covering for ${coveringName}: Meeting in ${leadMinutes} minutes` : `Meeting in ${leadMinutes} minutes`,
      message: `${prefix}Meeting for "${lead.companyName}" at ${followUp.dueTime || input.settings.reminderTimes.defaultFollowUpTime}. Purpose: ${followUp.purpose}`,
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
  users: User[]
): Omit<EmailOutboxRecord, 'id' | 'status' | 'createdAt'>[] {
  return notifications.flatMap((item) => {
    const user = users.find((row) => row.id === item.userId);
    if (!user || !user.email || !shouldSendEmail(item.type, user)) return [];
    return [{
      to: user.email,
      subject: item.title,
      body: item.message,
      relatedType: item.type,
      relatedId: item.followUpId || item.leadId,
      userId: user.id,
    }];
  });
}
