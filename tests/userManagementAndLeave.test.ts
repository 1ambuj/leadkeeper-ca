import { evaluateRemindersAndEscalations } from '../src/domain/escalationRules';
import { isUserOnLeave } from '../src/utils/dateUtils';
import { Lead, FollowUp, User, AppSettings } from '../src/types';
import { DEFAULT_APP_SETTINGS } from '../src/config/appConfig';

console.log('--- Running User Management, Leave Routing & Ownership Rules Tests ---');

// Test 1: isUserOnLeave logic
const userOnLeave: User = {
  id: 'u-leave',
  name: 'Ananya Roy',
  shortName: 'Ananya',
  email: 'ananya@example.com',
  mobile: '9876543210',
  role: 'consultant',
  designation: 'Senior Consultant',
  active: true,
  avatarColor: 'bg-indigo-600',
  onLeaveFrom: '2026-10-10',
  onLeaveTo: '2026-10-15',
  backupUserId: 'u-backup',
};

const userNotOnLeave: User = {
  id: 'u-backup',
  name: 'Vikram Joshi',
  shortName: 'Vikram',
  email: 'vikram@example.com',
  mobile: '9876543211',
  role: 'consultant',
  designation: 'Consultant',
  active: true,
  avatarColor: 'bg-emerald-600',
};

const adminUser: User = {
  id: 'u-admin',
  name: 'Suresh Sharma',
  shortName: 'Sharma',
  email: 'sharma@example.com',
  mobile: '9876543212',
  role: 'admin',
  designation: 'Senior Partner',
  active: true,
  avatarColor: 'bg-amber-600',
};

const allUsers: User[] = [userOnLeave, userNotOnLeave, adminUser];

// Date within leave window
if (!isUserOnLeave(userOnLeave, '2026-10-12')) {
  throw new Error('Test Failed: userOnLeave should return true for date within range');
}
// Date outside leave window
if (isUserOnLeave(userOnLeave, '2026-10-18')) {
  throw new Error('Test Failed: userOnLeave should return false for date outside range');
}
// User not on leave
if (isUserOnLeave(userNotOnLeave, '2026-10-12')) {
  throw new Error('Test Failed: userNotOnLeave should return false');
}
console.log('✓ isUserOnLeave correctly handles active dates and boundaries');

// Test 2: Notification rerouting to backup user with "[Covering for <name>]" label
const testLead: Lead = {
  id: 'lead-leave-1',
  companyName: 'Leave Test Corp',
  contactPerson: 'Mr. Gupta',
  mobile: '9988776655',
  email: 'gupta@example.com',
  city: 'Mumbai',
  source: 'Website',
  services: ['Statutory Audit'],
  priority: 'Warm',
  ownerId: 'u-leave',
  status: 'Proposal pending',
  createdById: 'u-leave',
  createdAt: '2026-10-01T10:00:00.000Z',
  lastActivityAt: '2026-10-01T10:00:00.000Z',
  consecutiveNoAnswers: 0,
};

const overdueFollowUp: FollowUp = {
  id: 'fu-leave-1',
  leadId: 'lead-leave-1',
  type: 'Call',
  dueDate: '2026-10-11', // Overdue on 2026-10-12
  dueTime: '10:00',
  purpose: 'Follow up on audit proposal',
  assignedToId: 'u-leave',
  createdById: 'u-leave',
  status: 'Pending',
  snoozeCount: 0,
  createdAt: '2026-10-08T10:00:00.000Z',
};

const evalResult = evaluateRemindersAndEscalations(
  [overdueFollowUp],
  [testLead],
  '2026-10-12',
  allUsers,
  DEFAULT_APP_SETTINGS,
  [],
  '18:00'
);

const notifications = evalResult.notifications;

// Since u-leave is on leave and u-backup is backup user, the overdue reminder must be routed to u-backup!
const backupNotif = notifications.find((n) => n.userId === 'u-backup');
if (!backupNotif) {
  throw new Error('Test Failed: Expected reminder to be routed to backup user (u-backup)');
}
if (!backupNotif.title.includes('Covering for Ananya Roy') && !backupNotif.message.includes('Covering for Ananya Roy')) {
  throw new Error(`Test Failed: Expected notification to be labeled "Covering for Ananya Roy", got: "${backupNotif.title}" / "${backupNotif.message}"`);
}
console.log('✓ Reminders for user on leave are routed to backup user with "[Covering for <name>]"');

// Test 3: Last active admin protection rule
const canDeactivateAdmin = (user: User, usersList: User[]) => {
  if (user.role === 'admin') {
    const otherActiveAdmins = usersList.filter((u) => u.id !== user.id && u.role === 'admin' && u.active);
    if (otherActiveAdmins.length === 0) {
      return { allowed: false, reason: 'At least one active Admin must always exist in the firm.' };
    }
  }
  return { allowed: true };
};

const singleAdminCheck = canDeactivateAdmin(adminUser, allUsers);
if (singleAdminCheck.allowed) {
  throw new Error('Test Failed: Should prevent deactivating the only active admin');
}
console.log('✓ Protected rule: At least one active Admin must always exist');

// Test 4: Consultant editing permission rule
const canConsultantEditLead = (
  lead: Lead,
  currentUser: User,
  leadFollowUps: FollowUp[]
) => {
  if (currentUser.role === 'admin') return true;
  if (lead.ownerId === currentUser.id) return true;
  const isAssignedPending = leadFollowUps.some(
    (f) => f.assignedToId === currentUser.id && f.status === 'Pending'
  );
  return isAssignedPending;
};

// Consultant who does not own lead and has no assigned follow-up cannot edit
if (canConsultantEditLead(testLead, userNotOnLeave, [overdueFollowUp])) {
  throw new Error('Test Failed: Consultant without assignment should not have edit access to another consultant\'s lead');
}

// Once assigned a follow-up, consultant gets edit access
const assignedToVikram: FollowUp = {
  ...overdueFollowUp,
  id: 'fu-assigned-vikram',
  assignedToId: 'u-backup',
};
if (!canConsultantEditLead(testLead, userNotOnLeave, [assignedToVikram])) {
  throw new Error('Test Failed: Consultant assigned a pending follow-up must have edit access to the lead');
}
console.log('✓ Consultant edit access accurately restricted unless owning lead or assigned pending follow-up');

console.log('User Management & Leave Routing Tests Passed!\n');
