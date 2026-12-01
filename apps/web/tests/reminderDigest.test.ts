import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';
import { runReminderJob } from '@shared/domain';
import {
  applyQuietHours,
  digestCountsFor,
  isEscalationNotification,
  isQuietHours,
  shouldSendEmail,
} from '@shared/domain';
import { FollowUp, Lead, Notification, User } from '@shared/types';

console.log('--- Running Digest, Meeting Reminder & Email Tests ---');

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function person(id: string, role: User['role'], name: string, extra: Partial<User> = {}): User {
  return {
    id,
    name,
    shortName: name.split(' ')[0],
    email: `${id}@ssa.test`,
    mobile: '9876543210',
    role,
    designation: role === 'admin' ? 'Admin' : 'Consultant',
    active: true,
    avatarColor: 'bg-slate-600',
    ...extra,
  };
}

function makeLead(id: string, ownerId: string, company: string): Lead {
  return {
    id,
    companyName: company,
    contactPerson: 'Ravi',
    mobile: '9811111111',
    email: `${id}@client.test`,
    city: 'Mumbai',
    source: 'Manual',
    services: [],
    priority: 'Warm',
    status: 'New',
    ownerId,
    createdById: ownerId,
    createdAt: '2026-09-01T00:00:00.000Z',
    lastActivityAt: '2026-10-08T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };
}

function makeFollowUp(id: string, leadId: string, assigneeId: string, dueDate: string, extra: Partial<FollowUp> = {}): FollowUp {
  return {
    id,
    leadId,
    dueDate,
    dueTime: '11:00',
    type: 'Call',
    purpose: 'Check in',
    assignedToId: assigneeId,
    createdById: assigneeId,
    createdAt: '2026-10-01T00:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
    ...extra,
  };
}

const admin = person('admin-a', 'admin', 'Suresh Sharma');
const amit = person('amit-a', 'consultant', 'Amit Verma');
const neha = person('neha-a', 'consultant', 'Neha Joshi');
const today = '2026-10-09';
const hidden = { ...DEFAULT_APP_SETTINGS, visibility: { consultantsCanViewOtherLeads: false } };
const ownLead = makeLead('lead-own', amit.id, 'Own Traders');
const otherLead = makeLead('lead-other', neha.id, 'Hidden Traders');
const overdueOwn = makeFollowUp('fu-own', ownLead.id, amit.id, '2026-10-01');
const overdueOther = makeFollowUp('fu-other', otherLead.id, neha.id, '2026-10-01');

const consultantDigest = runReminderJob(
  [overdueOwn, overdueOther],
  [ownLead, otherLead],
  today,
  [admin, amit, neha],
  hidden,
  [],
  '09:00'
);
const amitDigest = consultantDigest.notifications.find((item) => item.type === 'morning_digest' && item.userId === amit.id);
assert(Boolean(amitDigest), 'consultant gets one morning digest');
assert(amitDigest!.message.includes('Pending beyond due date: 1'), 'consultant digest counts only visible overdue work');
assert(amitDigest!.message.includes('open Today'), 'digest links to Today');
assert(!amitDigest!.message.includes('Hidden Traders'), 'consultant digest hides the other owner lead');
assert(!amitDigest!.message.includes('Team summary'), 'consultant digest has no firm-wide section');

const adminDigest = consultantDigest.notifications.find((item) => item.type === 'morning_digest' && item.userId === admin.id);
assert(Boolean(adminDigest), 'admin gets a digest');
assert(adminDigest!.message.includes('Team summary — pending beyond due date'), 'admin digest includes firm overdue counts');
assert(adminDigest!.message.includes('Amit Verma:'), 'admin digest names the consultant');
assert(adminDigest!.message.includes('Neha Joshi:'), 'admin digest includes every consultant with overdue work');

const amitCounts = digestCountsFor(amit, [ownLead, otherLead], [overdueOwn, overdueOther], hidden, today);
assert(amitCounts.overdue === 1, 'visibility limits the consultant digest counts');
const adminCounts = digestCountsFor(admin, [ownLead, otherLead], [overdueOwn, overdueOther], hidden, today);
assert(adminCounts.overdue === 2, 'admin digest can see both leads');

const second = runReminderJob(
  [overdueOwn, overdueOther],
  [ownLead, otherLead],
  today,
  [admin, amit, neha],
  hidden,
  consultantDigest.notifications,
  '09:00'
);
assert(second.notifications.length === 0, 'the same now creates no new notifications');
assert(second.emails.length === 0, 'the same now creates no new emails');

const away = person('away-a', 'consultant', 'Rahul Roy', {
  onLeaveFrom: '2026-10-08',
  onLeaveTo: '2026-10-16',
  backupUserId: amit.id,
});
const leaveLead = makeLead('lead-leave', away.id, 'Leave Traders');
const leaveFollowUp = makeFollowUp('fu-leave', leaveLead.id, away.id, '2026-10-01');
const leaveRun = runReminderJob([leaveFollowUp], [leaveLead], '2026-10-12', [admin, away, amit], DEFAULT_APP_SETTINGS, [], '09:00');
assert(!leaveRun.notifications.some((item) => item.type === 'morning_digest' && item.userId === away.id), 'a user on leave gets no digest');
const coveringDigest = leaveRun.notifications.find((item) => item.type === 'morning_digest' && item.userId === amit.id);
assert(Boolean(coveringDigest) && coveringDigest!.message.includes('Covering for Rahul Roy'), 'backup digest has a Covering for section');

const meeting = makeFollowUp('fu-meet', ownLead.id, amit.id, today, { type: 'Meeting', dueTime: '11:00', purpose: 'Site visit' });
const tooEarly = runReminderJob([meeting], [ownLead], today, [admin, amit], DEFAULT_APP_SETTINGS, [], '09:30');
assert(!tooEarly.notifications.some((item) => item.type === 'meeting_reminder'), 'meeting reminder waits until one hour before');
const onTime = runReminderJob([meeting], [ownLead], today, [admin, amit], DEFAULT_APP_SETTINGS, [], '10:00');
const meetingNote = onTime.notifications.find((item) => item.type === 'meeting_reminder');
assert(Boolean(meetingNote) && meetingNote!.userId === amit.id, 'meeting reminder is created one hour before');
const done = runReminderJob([{ ...meeting, status: 'Done' }], [ownLead], today, [admin, amit], DEFAULT_APP_SETTINGS, [], '10:00');
assert(!done.notifications.some((item) => item.type === 'meeting_reminder'), 'a completed meeting does not get a reminder');
const cancelled = runReminderJob([{ ...meeting, status: 'Cancelled' }], [ownLead], today, [admin, amit], DEFAULT_APP_SETTINGS, [], '10:00');
assert(!cancelled.notifications.some((item) => item.type === 'meeting_reminder'), 'a cancelled meeting does not get a reminder');
const moved = runReminderJob([{ ...meeting, status: 'Rescheduled' }], [ownLead], today, [admin, amit], DEFAULT_APP_SETTINGS, [], '10:00');
assert(!moved.notifications.some((item) => item.type === 'meeting_reminder'), 'a rescheduled meeting does not get a reminder');

const dueToday = makeFollowUp('fu-today', ownLead.id, amit.id, today);
const night = runReminderJob([dueToday], [ownLead], today, [admin, amit], DEFAULT_APP_SETTINGS, [], '21:00');
assert(!night.notifications.some((item) => item.type === 'due_today'), 'quiet hours hold a non-urgent reminder');
assert(isQuietHours('21:00', '20:00', '08:00') && !isQuietHours('09:00', '20:00', '08:00'), 'quiet hours are 8 PM to 8 AM');
const held = applyQuietHours(
  [
    { ...meetingNote!, type: 'due_today' },
    { ...meetingNote!, id: 'esc', type: 'overdue_7d_admin' },
  ],
  '21:00',
  DEFAULT_APP_SETTINGS
);
assert(held.length === 1 && held[0].type === 'overdue_7d_admin', 'escalations still go out during quiet hours');

const quietUser = person('quiet-a', 'consultant', 'Quiet User', {
  notificationPreferences: { emailDigest: false, emailReminders: false },
});
const quietLead = makeLead('lead-quiet', quietUser.id, 'Quiet Traders');
const quietFollowUp = makeFollowUp('fu-quiet', quietLead.id, quietUser.id, '2026-09-20');
const mailed = runReminderJob([quietFollowUp], [quietLead], today, [admin, quietUser], DEFAULT_APP_SETTINGS, [], '09:00');
assert(mailed.notifications.some((item) => item.userId === quietUser.id && item.type === 'morning_digest'), 'in-app digest is still created when email is off');
assert(!mailed.emails.some((item) => item.userId === quietUser.id && item.relatedType === 'morning_digest'), 'digest email is skipped when that preference is off');
assert(!mailed.emails.some((item) => item.userId === quietUser.id && item.relatedType === 'overdue_1d'), 'reminder email is skipped when that preference is off');
assert(
  mailed.emails.some((item) => item.userId === quietUser.id && isEscalationNotification(item.relatedType as Notification['type'])),
  'escalation emails still go out when other email is off'
);
assert(shouldSendEmail('overdue_7d_admin', quietUser) && !shouldSendEmail('morning_digest', quietUser), 'locked escalation email ignores the preference');

const again = runReminderJob([quietFollowUp], [quietLead], today, [admin, quietUser], DEFAULT_APP_SETTINGS, mailed.notifications, '09:00');
assert(again.notifications.length === 0 && again.emails.length === 0, 'running the job twice with the same now adds nothing');

console.log('✓ Digest, meeting reminder and email tests passed');
