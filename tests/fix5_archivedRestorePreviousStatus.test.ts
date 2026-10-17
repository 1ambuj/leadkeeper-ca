import { evaluateRemindersAndEscalations } from '../src/domain/escalationRules';
import { shouldReactivateArchivedLead } from '../src/domain/leadRules';
import { Lead, User } from '../src/types';

export function runFix5Tests() {
  console.log('--- Running Fix 5 Tests: Restore previous status upon archived revisit date ---');

  const testUser: User = {
    id: 'u-owner-1',
    name: 'Amit Verma',
    shortName: 'Amit',
    email: 'amit@ssaca.in',
    mobile: '9820000001',
    role: 'consultant',
    designation: 'Consultant',
    active: true,
    avatarColor: 'bg-blue-600 text-white',
  };

  // Test Lead archived from 'Proposal pending' stage
  const archivedLeadWithPrevStatus: Lead = {
    id: 'lead-archived-1',
    companyName: 'Bhavna Exports Pvt Ltd',
    contactPerson: 'Bhavna Shah',
    mobile: '9820112233',
    email: 'bhavna@exports.com',
    city: 'Ahmedabad',
    source: 'Referral',
    services: ['ROC Annual Filing'],
    priority: 'Warm',
    status: 'Archived',
    previousStatus: 'Proposal pending', // Was in Proposal pending before archiving!
    archiveRevisitDate: '2026-10-15',
    archiveReason: 'Client requested to reconnect after audit signoff',
    ownerId: 'u-owner-1',
    createdById: 'u-owner-1',
    createdAt: '2026-08-01T00:00:00.000Z',
    lastActivityAt: '2026-08-01T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };

  // Test Lead archived from 'Consultation' stage
  const archivedLeadConsultation: Lead = {
    id: 'lead-archived-2',
    companyName: 'Chopra Logistics',
    contactPerson: 'Deepak Chopra',
    mobile: '9820998877',
    email: 'deepak@chopra.com',
    city: 'Delhi',
    source: 'Walk-in',
    services: ['Statutory Audit'],
    priority: 'Hot',
    status: 'Archived',
    previousStatus: 'Consultation', // Was in Consultation before archiving!
    archiveRevisitDate: '2026-10-15',
    archiveReason: 'Waiting for board meeting decision',
    ownerId: 'u-owner-1',
    createdById: 'u-owner-1',
    createdAt: '2026-08-01T00:00:00.000Z',
    lastActivityAt: '2026-08-01T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };

  // Lead without previousStatus (fallback test)
  const archivedLeadNoPrev: Lead = {
    id: 'lead-archived-3',
    companyName: 'Zenith Tech',
    contactPerson: 'Anand Kumar',
    mobile: '9820554433',
    email: 'anand@zenith.com',
    city: 'Pune',
    source: 'Website',
    services: ['Company Incorporation & MCA'],
    priority: 'Cold',
    status: 'Archived',
    previousStatus: undefined,
    archiveRevisitDate: '2026-10-15',
    archiveReason: 'Incorporation delayed',
    ownerId: 'u-owner-1',
    createdById: 'u-owner-1',
    createdAt: '2026-08-01T00:00:00.000Z',
    lastActivityAt: '2026-08-01T00:00:00.000Z',
    consecutiveNoAnswers: 0,
  };

  const simDate = '2026-10-15'; // Revisit date reached

  if (!shouldReactivateArchivedLead(archivedLeadWithPrevStatus, simDate)) {
    throw new Error('Lead should be flagged for reactivation when revisit date is reached');
  }

  const result = evaluateRemindersAndEscalations(
    [],
    [archivedLeadWithPrevStatus, archivedLeadConsultation, archivedLeadNoPrev],
    simDate,
    [testUser]
  );

  // Assertions
  const status1 = result.reopenedLeadStatuses['lead-archived-1'];
  if (status1 !== 'Proposal pending') {
    throw new Error(
      `Expected restored status 'Proposal pending', but got '${status1}'. Must not force 'New'!`
    );
  }
  console.log('✓ Restored lead 1 to previousStatus "Proposal pending" (not "New")');

  const status2 = result.reopenedLeadStatuses['lead-archived-2'];
  if (status2 !== 'Consultation') {
    throw new Error(
      `Expected restored status 'Consultation', but got '${status2}'. Must not force 'New'!`
    );
  }
  console.log('✓ Restored lead 2 to previousStatus "Consultation" (not "New")');

  const status3 = result.reopenedLeadStatuses['lead-archived-3'];
  if (status3 !== 'New') {
    throw new Error(`Expected fallback to 'New' when previousStatus is undefined, got '${status3}'`);
  }
  console.log('✓ Fallback to "New" when no previousStatus was specified');

  console.log('Fix 5 Tests Passed!\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runFix5Tests();
}
