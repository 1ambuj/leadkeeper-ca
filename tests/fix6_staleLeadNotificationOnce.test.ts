import { evaluateRemindersAndEscalations } from '../src/domain/escalationRules';
import { isLeadStale } from '../src/domain/leadRules';
import { Lead, User } from '../src/types';

export function runFix6Tests() {
  console.log('--- Running Fix 6 Tests: Stale lead notifications once per lead until activity ---');

  const staleLimits = {
    Hot: 3,
    Warm: 7,
    Cold: 30,
  };

  const testUser: User = {
    id: 'u-owner-2',
    name: 'Neha Joshi',
    shortName: 'Neha',
    email: 'neha@ssaca.in',
    mobile: '9820000002',
    role: 'consultant',
    designation: 'Consultant',
    active: true,
    avatarColor: 'bg-emerald-600 text-white',
  };

  // 1. Hot lead with 4 days inactivity (limit is 3) -> Stale!
  const hotStaleLead: Lead = {
    id: 'lead-hot-stale',
    companyName: 'Prime Retail India Ltd',
    contactPerson: 'Manoj Tiwari',
    mobile: '9820888888',
    email: 'manoj@primeretail.com',
    city: 'Mumbai',
    source: 'Website',
    services: ['GST Return & Audit'],
    priority: 'Hot',
    status: 'New',
    ownerId: 'u-owner-2',
    createdById: 'u-owner-2',
    createdAt: '2026-10-01T00:00:00.000Z',
    lastActivityAt: '2026-10-01T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };

  const simDate1 = '2026-10-05'; // 4 days later

  if (!isLeadStale(hotStaleLead, simDate1, staleLimits)) {
    throw new Error('Hot lead with 4 days inactivity must be stale (limit is 3)!');
  }
  console.log('✓ isLeadStale accurately flagged Hot lead after 4 days of inactivity');

  // First run: should generate stale_lead notification to owner
  const res1 = evaluateRemindersAndEscalations(
    [],
    [hotStaleLead],
    simDate1,
    [testUser],
    { staleLimits }
  );

  const staleNotif1 = res1.notifications.find(
    (n) => n.userId === 'u-owner-2' && n.leadId === 'lead-hot-stale' && n.type === 'stale_lead'
  );
  if (!staleNotif1) {
    throw new Error('Expected stale_lead notification to owner!');
  }
  if (!res1.staleLeadIdsNotified.includes('lead-hot-stale')) {
    throw new Error('Expected lead-hot-stale in staleLeadIdsNotified list');
  }
  console.log('✓ Successfully generated stale_lead notification to owner on first occurrence');

  // Second run: Simulate that staleNotificationSentAt was recorded
  const hotStaleLeadRecorded: Lead = {
    ...hotStaleLead,
    staleNotificationSentAt: '2026-10-05T10:00:00.000Z',
  };

  const simDate2 = '2026-10-06'; // Day 5, still inactive
  const res2 = evaluateRemindersAndEscalations(
    [],
    [hotStaleLeadRecorded],
    simDate2,
    [testUser],
    { staleLimits },
    res1.notifications
  );

  const duplicateNotif = res2.notifications.find(
    (n) => n.leadId === 'lead-hot-stale' && n.type === 'stale_lead'
  );
  if (duplicateNotif) {
    throw new Error('Duplicate stale notification sent! Must only send once until new activity happens.');
  }
  console.log('✓ Successfully suppressed duplicate stale notification on subsequent days');

  // Third run: Simulate NEW ACTIVITY happens (e.g. note added or follow-up logged)
  const leadAfterActivity: Lead = {
    ...hotStaleLeadRecorded,
    lastActivityAt: '2026-10-07T12:00:00.000Z', // New activity occurred after stale notification!
  };

  // Fast forward to 4 days after the new activity (Day 11)
  const simDate3 = '2026-10-12';
  const res3 = evaluateRemindersAndEscalations(
    [],
    [leadAfterActivity],
    simDate3,
    [testUser],
    { staleLimits },
    res1.notifications
  );

  const newActivityStaleNotif = res3.notifications.find(
    (n) => n.leadId === 'lead-hot-stale' && n.type === 'stale_lead'
  );
  if (!newActivityStaleNotif) {
    throw new Error('Expected new stale notification after new activity became stale again!');
  }
  console.log('✓ Correctly triggered new stale notification after a fresh period of inactivity');

  console.log('Fix 6 Tests Passed!\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runFix6Tests();
}
