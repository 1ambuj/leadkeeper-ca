import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';
import {
  planCreateUser,
  planStartLeave,
  planUpdateUser,
  planUserDeactivation,
  resolveReminderRecipient,
  runReminderJob,
} from '@shared/domain';
import { FollowUp, Lead, User } from '@shared/types';

console.log('--- Running User Management, Leave Routing & Ownership Rules Tests ---');

function user(partial: Partial<User> & Pick<User, 'id' | 'name' | 'role'>): User {
  return {
    shortName: partial.name.split(' ')[0],
    email: `${partial.id}@ssa.test`,
    mobile: '9876543210',
    designation: partial.role === 'admin' ? 'Admin' : 'Consultant',
    active: true,
    avatarColor: 'bg-slate-600',
    ...partial,
  };
}

const admin = user({ id: 'admin-1', name: 'Suresh Sharma', role: 'admin', email: 'sharma@ssa.test', mobile: '9811111111' });
const secondAdmin = user({ id: 'admin-2', name: 'Meera Iyer', role: 'admin', email: 'meera@ssa.test', mobile: '9822222222' });
const consultant = user({ id: 'con-1', name: 'Ananya Roy', role: 'consultant', email: 'ananya@ssa.test', mobile: '9833333333' });
const backup = user({ id: 'con-2', name: 'Vikram Joshi', role: 'consultant', email: 'vikram@ssa.test', mobile: '9844444444' });
const onLeaveBackup = user({
  id: 'con-3',
  name: 'Neha Joshi',
  role: 'consultant',
  email: 'neha@ssa.test',
  mobile: '9855555555',
  onLeaveFrom: '2026-10-10',
  onLeaveTo: '2026-10-20',
  backupUserId: 'con-2',
});

const lead = (partial: Partial<Lead> & Pick<Lead, 'id' | 'ownerId' | 'status'>): Lead => ({
  companyName: 'Leave Test Corp',
  contactPerson: 'Mr. Gupta',
  mobile: '9988776655',
  email: 'gupta@example.com',
  city: 'Mumbai',
  source: 'Website',
  services: ['Statutory Audit'],
  priority: 'Warm',
  createdById: partial.ownerId,
  createdAt: '2026-10-01T10:00:00.000Z',
  lastActivityAt: '2026-10-01T10:00:00.000Z',
  consecutiveNoAnswers: 0,
  ...partial,
});

const followUp = (partial: Partial<FollowUp> & Pick<FollowUp, 'id' | 'leadId' | 'assignedToId' | 'dueDate'>): FollowUp => ({
  type: 'Call',
  purpose: 'Follow up on audit proposal',
  createdById: partial.assignedToId,
  status: 'Pending',
  snoozeCount: 0,
  createdAt: '2026-10-08T10:00:00.000Z',
  ...partial,
});

const lastAdminBlock = planUserDeactivation({
  actor: admin,
  users: [admin, consultant],
  leads: [],
  followUps: [],
  userId: admin.id,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (lastAdminBlock.ok) throw new Error('Test Failed: the only active admin must not be deactivated');
if (!lastAdminBlock.error.includes('At least one active Admin')) {
  throw new Error(`Test Failed: last-admin message missing, got ${lastAdminBlock.error}`);
}

const roleBlock = planUpdateUser(admin, [admin, consultant], admin.id, { role: 'consultant' });
if (roleBlock.ok) throw new Error('Test Failed: the only active admin must not change role');

const allowedWithSecondAdmin = planUpdateUser(secondAdmin, [admin, secondAdmin], admin.id, { role: 'consultant' });
if (!allowedWithSecondAdmin.ok) throw new Error('Test Failed: role change must be allowed when another admin remains');
if (!allowedWithSecondAdmin.audits.some((entry) => entry.action === 'Role Changed' && entry.oldValue === 'admin' && entry.newValue === 'consultant')) {
  throw new Error('Test Failed: role change must be written with old and new values');
}
console.log('✓ Last active admin cannot be deactivated or changed to consultant');

const consultantAttempt = planCreateUser(consultant, {
  name: 'New Person',
  email: 'new@ssa.test',
  mobile: '9866666666',
  role: 'consultant',
  designation: 'Consultant',
}, [admin, consultant]);
if (consultantAttempt.ok) throw new Error('Test Failed: a consultant must not add users');

const badEmail = planCreateUser(admin, {
  name: 'New Person',
  email: 'not-an-email',
  mobile: '9866666666',
  role: 'consultant',
  designation: 'Consultant',
}, [admin]);
if (badEmail.ok) throw new Error('Test Failed: invalid email must be rejected');

const duplicateEmail = planCreateUser(admin, {
  name: 'Copy',
  email: 'Ananya@ssa.test',
  mobile: '9866666666',
  role: 'consultant',
  designation: 'Consultant',
}, [admin, consultant]);
if (duplicateEmail.ok) throw new Error('Test Failed: duplicate email must be rejected');
console.log('✓ Admin gate, email format, and unique email are enforced');

const openLead = lead({ id: 'lead-open', ownerId: consultant.id, status: 'Proposal pending' });
const archivedLead = lead({ id: 'lead-archived', ownerId: consultant.id, status: 'Archived', companyName: 'Archived Co' });
const closedLead = lead({ id: 'lead-closed', ownerId: consultant.id, status: 'Closed', companyName: 'Closed Co' });
const pending = followUp({ id: 'fu-1', leadId: openLead.id, assignedToId: consultant.id, dueDate: '2026-10-12' });
const archivedPending = followUp({ id: 'fu-arch', leadId: archivedLead.id, assignedToId: backup.id, dueDate: '2026-10-13' });

const blocked = planUserDeactivation({
  actor: admin,
  users: [admin, consultant, backup],
  leads: [openLead, archivedLead, closedLead],
  followUps: [pending, archivedPending],
  userId: consultant.id,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (blocked.ok) throw new Error('Test Failed: deactivation must block when open leads or pending follow-ups exist');
if (blocked.openLeadCount !== 2 || blocked.pendingFollowUpCount !== 2) {
  throw new Error(`Test Failed: expected 2 open leads and 2 pending follow-ups, got ${blocked.openLeadCount} and ${blocked.pendingFollowUpCount}`);
}

const moved = planUserDeactivation({
  actor: admin,
  users: [admin, consultant, backup],
  leads: [openLead, archivedLead, closedLead],
  followUps: [pending, archivedPending],
  userId: consultant.id,
  newOwnerId: backup.id,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (!moved.ok) throw new Error(`Test Failed: reassignment should allow deactivation, got ${moved.error}`);
const movedUser = moved.users.find((item) => item.id === consultant.id);
const movedOpen = moved.leads.find((item) => item.id === openLead.id);
const movedArchived = moved.leads.find((item) => item.id === archivedLead.id);
const movedClosed = moved.leads.find((item) => item.id === closedLead.id);
const movedPending = moved.followUps.find((item) => item.id === pending.id);
const movedArchivedPending = moved.followUps.find((item) => item.id === archivedPending.id);
if (!movedUser || movedUser.active) throw new Error('Test Failed: user must be inactive in the same result');
if (movedOpen?.ownerId !== backup.id || movedArchived?.ownerId !== backup.id) {
  throw new Error('Test Failed: open and archived leads must move together');
}
if (movedClosed?.ownerId !== consultant.id) throw new Error('Test Failed: a closed lead must stay with the old owner');
if (movedPending?.assignedToId !== backup.id || movedArchivedPending?.assignedToId !== backup.id) {
  throw new Error('Test Failed: pending follow-ups must move in the same result');
}
if (!moved.audits.some((entry) => entry.action === 'User Deactivated' && entry.oldValue === 'active: true' && entry.newValue === 'active: false')) {
  throw new Error('Test Failed: deactivation audit must store old and new values');
}
console.log('✓ Deactivation is blocked until a new owner is chosen, then leads and follow-ups move together');

const overlap = planStartLeave(admin, [admin, consultant, onLeaveBackup], consultant.id, '2026-10-12', '2026-10-14', onLeaveBackup.id);
if (overlap.ok) throw new Error('Test Failed: a backup who is already on leave in that period must be rejected');
const samePerson = planStartLeave(admin, [admin, consultant, backup], consultant.id, '2026-10-12', '2026-10-14', consultant.id);
if (samePerson.ok) throw new Error('Test Failed: backup cannot be the same person');
const started = planStartLeave(admin, [admin, consultant, backup], consultant.id, '2026-10-10', '2026-10-15', backup.id);
if (!started.ok) throw new Error(`Test Failed: valid leave must be accepted, got ${started.error}`);
console.log('✓ Leave backup must be active, different, and not already on leave');

const away = user({
  id: consultant.id,
  name: consultant.name,
  role: 'consultant',
  email: consultant.email,
  mobile: consultant.mobile,
  onLeaveFrom: '2026-10-10',
  onLeaveTo: '2026-10-15',
  backupUserId: backup.id,
});
const dueFollowUp = followUp({ id: 'fu-leave', leadId: 'lead-leave', assignedToId: away.id, dueDate: '2026-10-12' });
const dueLead = lead({ id: 'lead-leave', ownerId: away.id, status: 'Proposal pending' });
const roster = [admin, away, backup];

// Pin clock to daytime: quiet hours (20:00–08:00) drop due_today, so a wall-clock
 // default (or any quiet-hour time) makes this assertion fail intermittently.
const daytime = '10:00';
const insideLeave = runReminderJob(
  [dueFollowUp],
  [dueLead],
  '2026-10-12',
  roster,
  DEFAULT_APP_SETTINGS,
  [],
  daytime
);
const covering = insideLeave.notifications.find((item) => item.userId === backup.id && item.followUpId === dueFollowUp.id);
const coveringBlob = `${covering?.title ?? ''} ${covering?.message ?? ''}`.toLowerCase();
if (!covering || !coveringBlob.includes(`covering for ${away.name.toLowerCase()}`)) {
  throw new Error('Test Failed: inside the leave window the backup must receive covering-for wording with the away user name');
}
if (insideLeave.notifications.some((item) => item.userId === away.id && item.followUpId === dueFollowUp.id)) {
  throw new Error('Test Failed: the person on leave must not also receive that reminder');
}

const again = runReminderJob(
  [dueFollowUp],
  [dueLead],
  '2026-10-12',
  roster,
  DEFAULT_APP_SETTINGS,
  insideLeave.notifications,
  daytime
);
if (again.notifications.some((item) => item.followUpId === dueFollowUp.id && item.type === covering.type)) {
  throw new Error('Test Failed: the same reminder must not be sent twice on the same day');
}

const afterLeave = runReminderJob(
  [dueFollowUp],
  [dueLead],
  '2026-10-16',
  roster,
  DEFAULT_APP_SETTINGS,
  [],
  daytime
);
const backToOwner = afterLeave.notifications.find((item) => item.followUpId === dueFollowUp.id && item.userId === away.id);
if (!backToOwner || backToOwner.userId !== away.id) {
  throw new Error('Test Failed: after the leave dates the original user must receive the reminder');
}
if (`${backToOwner.title} ${backToOwner.message}`.includes('Covering for')) {
  throw new Error('Test Failed: a date outside leave must not say Covering for');
}

const returned = { ...away, onLeaveFrom: undefined, onLeaveTo: undefined, backupUserId: undefined };
const endedEarly = runReminderJob(
  [dueFollowUp],
  [dueLead],
  '2026-10-12',
  [admin, returned, backup],
  DEFAULT_APP_SETTINGS,
  [],
  daytime
);
const direct = endedEarly.notifications.find((item) => item.followUpId === dueFollowUp.id);
if (!direct || direct.userId !== returned.id) {
  throw new Error('Test Failed: ending leave early must route the same date back to the user');
}
const routed = resolveReminderRecipient([admin, returned, backup], returned.id, '2026-10-12');
if (routed.userId !== returned.id || routed.coveringName) {
  throw new Error('Test Failed: resolveReminderRecipient must stop covering once leave dates are cleared');
}
console.log('✓ Simulate time moves reminders to the backup during leave and back when leave ends');

console.log('User Management & Leave Routing Tests Passed!\n');
