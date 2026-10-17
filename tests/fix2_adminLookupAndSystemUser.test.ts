import { evaluateRemindersAndEscalations } from '../src/domain/escalationRules';
import { SYSTEM_USER } from '../src/config/appConfig';
import { User, Lead, FollowUp } from '../src/types';

export function runFix2Tests() {
  console.log('--- Running Fix 2 Tests: Admin lookup by role & dedicated System User ---');

  // Verify dedicated SYSTEM_USER
  if (SYSTEM_USER.id !== 'system') throw new Error('SYSTEM_USER id must be "system"');
  if (SYSTEM_USER.role !== 'admin') throw new Error('SYSTEM_USER role must be "admin"');
  console.log('✓ Dedicated SYSTEM_USER is verified with id="system"');

  // Setup test users where 'u1' is NOT an admin, and 'admin-10', 'admin-20' ARE admins
  const testUsers: User[] = [
    {
      id: 'u1',
      name: 'Amit Former Partner',
      shortName: 'Amit',
      email: 'amit@ssaca.in',
      mobile: '9811122334',
      role: 'consultant', // Not an admin!
      designation: 'Consultant',
      active: true,
      avatarColor: 'bg-blue-600 text-white',
    },
    {
      id: 'admin-10',
      name: 'Partner Priya Sen',
      shortName: 'Priya',
      email: 'priya@ssaca.in',
      mobile: '9820011223',
      role: 'admin',
      designation: 'Partner',
      active: true,
      avatarColor: 'bg-purple-600 text-white',
    },
    {
      id: 'admin-20',
      name: 'Partner Rajesh Gupta',
      shortName: 'Rajesh',
      email: 'rajesh@ssaca.in',
      mobile: '9820033445',
      role: 'admin',
      designation: 'Managing Partner',
      active: true,
      avatarColor: 'bg-amber-600 text-white',
    },
    SYSTEM_USER,
  ];

  const testLead: Lead = {
    id: 'lead-admin-test',
    companyName: 'Acme Advisory Ltd',
    contactPerson: 'Suresh Patel',
    mobile: '9820123456',
    email: 'suresh@acme.com',
    city: 'Mumbai',
    source: 'Referral',
    services: ['Statutory Audit'],
    priority: 'Hot',
    status: 'New',
    ownerId: 'u1',
    createdById: 'u1',
    createdAt: '2026-09-01T00:00:00.000Z',
    lastActivityAt: '2026-09-01T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };

  // Follow-up overdue by 10 working days
  const overdueFu: FollowUp = {
    id: 'fu-overdue-10d',
    leadId: 'lead-admin-test',
    dueDate: '2026-09-01',
    dueTime: '11:00',
    type: 'Call',
    purpose: 'Review audit requirements',
    assignedToId: 'u1',
    createdById: 'u1',
    createdAt: '2026-09-01T00:00:00.000Z',
    status: 'Pending',
    snoozeCount: 0,
  };

  const simDate = '2026-09-15';
  const result = evaluateRemindersAndEscalations(
    [overdueFu],
    [testLead],
    simDate,
    testUsers
  );

  const adminNotifs = result.notifications.filter((n) => n.type === 'overdue_7d_admin');

  // Verify that 'u1' did NOT receive admin escalation because u1 is a consultant
  const u1AdminNotif = adminNotifs.find((n) => n.userId === 'u1');
  if (u1AdminNotif) {
    throw new Error('u1 should NOT have received overdue_7d_admin since role is consultant!');
  }
  console.log('✓ Did not send admin escalation to hardcoded "u1" because role is consultant');

  // Verify that BOTH real admins (admin-10 and admin-20) received the notification
  const admin10Notif = adminNotifs.find((n) => n.userId === 'admin-10');
  const admin20Notif = adminNotifs.find((n) => n.userId === 'admin-20');
  if (!admin10Notif || !admin20Notif) {
    throw new Error('All admins with role==="admin" must receive overdue_7d_admin escalation!');
  }
  console.log('✓ Found all admins by role (admin-10 and admin-20) and dispatched partner escalations to all');

  // Verify system user does NOT receive partner notifications
  const systemNotif = adminNotifs.find((n) => n.userId === 'system');
  if (systemNotif) throw new Error('SYSTEM_USER should not receive notifications intended for human admins');
  console.log('✓ System user was correctly excluded from receiving notifications');

  console.log('Fix 2 Tests Passed!\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runFix2Tests();
}
