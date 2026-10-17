import { evaluateRemindersAndEscalations, calculateWorkingDaysEscalationLevel } from '../src/domain/escalationRules';
import { countWorkingDaysOverdue, isWorkingDay } from '../src/utils/dateUtils';
import { User, Lead, FollowUp, Holiday, Notification } from '../src/types';

export function runFix3Tests() {
  console.log('--- Running Fix 3 Tests: Working days overdue & daily escalation idempotency ---');

  // Configure working days: Mon-Fri (1-5) and Saturday (6). Sunday (0) is off.
  const workingDays = [1, 2, 3, 4, 5, 6];
  const holidays: Holiday[] = [
    { id: 'hol-1', date: '2026-10-02', name: 'Gandhi Jayanti' },
    { id: 'hol-2', date: '2026-10-20', name: 'Dussehra' },
  ];

  // Test 1: Verify isWorkingDay correctly skips Sunday and holiday
  if (isWorkingDay('2026-10-11', workingDays, holidays)) {
    throw new Error('2026-10-11 is a Sunday, should not be a working day');
  }
  if (isWorkingDay('2026-10-02', workingDays, holidays)) {
    throw new Error('2026-10-02 is Gandhi Jayanti, should not be a working day');
  }
  if (!isWorkingDay('2026-10-03', workingDays, holidays)) {
    throw new Error('2026-10-03 is Saturday, should be a working day');
  }
  console.log('✓ Working day checker accurately skips Sundays and holidays');

  // Test 2: countWorkingDaysOverdue between Thursday 2026-10-01 and Monday 2026-10-05
  // Days:
  // Friday 2026-10-02 is Holiday (0 work days)
  // Saturday 2026-10-03 is Saturday (1 work day)
  // Sunday 2026-10-04 is Sunday (0 work days)
  // Monday 2026-10-05 is Monday (2 work days)
  const workDaysOverdue = countWorkingDaysOverdue(
    '2026-10-01',
    '11:00',
    '2026-10-05',
    '18:00',
    workingDays,
    holidays
  );
  if (workDaysOverdue !== 2) {
    throw new Error(`Expected 2 working days overdue, got ${workDaysOverdue}`);
  }
  console.log('✓ countWorkingDaysOverdue correctly counted 2 working days, skipping Gandhi Jayanti & Sunday');

  // Test 3: Due date AND time check
  // Due today at 19:00, but current time is 11:00 -> not overdue yet (0 overdue)
  const futureTimeOverdue = countWorkingDaysOverdue(
    '2026-10-05',
    '19:00',
    '2026-10-05',
    '11:00',
    workingDays,
    holidays
  );
  if (futureTimeOverdue !== 0) {
    throw new Error('When due time is in the future on the same day, overdue count must be 0');
  }
  console.log('✓ Due time in the future on the same day correctly returns 0 overdue');

  // Test 4: Escalation tiers (Assignee at 1, Owner at 3, Admin at 7 working days)
  const users: User[] = [
    {
      id: 'u-assignee',
      name: 'Amit Verma',
      shortName: 'Amit',
      email: 'amit@ssaca.in',
      mobile: '9820000001',
      role: 'consultant',
      designation: 'Consultant',
      active: true,
      avatarColor: 'bg-blue-600 text-white',
    },
    {
      id: 'u-owner',
      name: 'Neha Joshi',
      shortName: 'Neha',
      email: 'neha@ssaca.in',
      mobile: '9820000002',
      role: 'consultant',
      designation: 'Consultant',
      active: true,
      avatarColor: 'bg-purple-600 text-white',
    },
    {
      id: 'u-admin',
      name: 'Mr. Sharma',
      shortName: 'Sharma',
      email: 'sharma@ssaca.in',
      mobile: '9820000003',
      role: 'admin',
      designation: 'Partner',
      active: true,
      avatarColor: 'bg-slate-800 text-amber-300',
    },
  ];

  const lead: Lead = {
    id: 'lead-esc-1',
    companyName: 'Apex Textiles Ltd',
    contactPerson: 'Karan Mehra',
    mobile: '9819999999',
    email: 'karan@apex.com',
    city: 'Surat',
    source: 'Website',
    services: ['GST Return & Audit'],
    priority: 'Hot',
    status: 'New',
    ownerId: 'u-owner',
    createdById: 'u-owner',
    createdAt: '2026-10-01T00:00:00.000Z',
    lastActivityAt: '2026-10-01T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };

  // Follow-up due on 2026-10-01. On 2026-10-10 (Surat), working days overdue is ~7 days.
  const followUp: FollowUp = {
    id: 'fu-esc-1',
    leadId: 'lead-esc-1',
    dueDate: '2026-10-01',
    dueTime: '11:00',
    type: 'Call',
    purpose: 'Discuss GST tax assessment audit',
    assignedToId: 'u-assignee',
    createdById: 'u-owner',
    createdAt: '2026-10-01T00:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  };

  const simDate = '2026-10-10'; // 7 working days later
  const res1 = evaluateRemindersAndEscalations(
    [followUp],
    [lead],
    simDate,
    users,
    { workingDays, holidays }
  );

  const hasAssigneeNotif = res1.notifications.some(
    (n) => n.userId === 'u-assignee' && n.type === 'overdue_1d'
  );
  const hasOwnerNotif = res1.notifications.some(
    (n) => n.userId === 'u-owner' && n.type === 'overdue_3d_owner'
  );
  const hasAdminNotif = res1.notifications.some(
    (n) => n.userId === 'u-admin' && n.type === 'overdue_7d_admin'
  );

  if (!hasAssigneeNotif) throw new Error('Assignee must receive daily reminder!');
  if (!hasOwnerNotif) throw new Error('Owner must be added at >= 3 working days!');
  if (!hasAdminNotif) throw new Error('Admin must be added at >= 7 working days!');
  console.log('✓ All 3 tiers notified: Assignee (daily), Owner (3 days), Admin (7 days)');

  // Test 5: Idempotency - never send duplicate notification for the same day
  const existingNotifications: Notification[] = [...res1.notifications];
  const res2 = evaluateRemindersAndEscalations(
    [followUp],
    [lead],
    simDate, // same date!
    users,
    { workingDays, holidays },
    existingNotifications
  );

  if (res2.notifications.length !== 0) {
    throw new Error(
      `Idempotency failed: expected 0 new notifications on the same day, got ${res2.notifications.length}`
    );
  }
  console.log('✓ Never sends duplicate notification for the same user + followUp on the same date');

  console.log('Fix 3 Tests Passed!\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runFix3Tests();
}
