import { canCompleteFollowUp } from '../src/domain/followUpRules';

export function runFix1Tests() {
  console.log('--- Running Fix 1 Tests: completeFollowUp validation & atomic notifications ---');

  // Test 1: Missing outcome fails validation
  const res1 = canCompleteFollowUp({
    outcome: undefined as any,
    outcomeNote: 'Spoke with client',
  });
  if (res1.isValid) throw new Error('Expected failure when outcome is missing');
  console.log('✓ Validation fails when outcome is missing');

  // Test 2: 'Spoke, interested' without next follow-up date fails validation
  const res2 = canCompleteFollowUp({
    outcome: 'Spoke, interested',
    outcomeNote: 'Client is interested in ROC filing',
    nextFollowUpDate: '',
  });
  if (res2.isValid) throw new Error('Expected failure when nextFollowUpDate is missing for interested client');
  console.log('✓ Validation fails when interested client has no next follow-up date');

  // Test 3: 'Not interested' without closed reason fails validation
  const res3 = canCompleteFollowUp({
    outcome: 'Not interested',
    outcomeNote: 'Budget mismatch',
    closedReason: undefined,
  });
  if (res3.isValid) throw new Error('Expected failure when closedReason is missing for Not interested');
  console.log('✓ Validation fails when Not interested has no closed reason');

  // Test 4: 'Not now' without archive revisit date fails validation
  const res4 = canCompleteFollowUp({
    outcome: 'Not now',
    outcomeNote: 'Client busy with year-end',
    archiveRevisitDate: '',
  });
  if (res4.isValid) throw new Error('Expected failure when archiveRevisitDate is missing');
  console.log('✓ Validation fails when archive revisit date is missing');

  // Test 5: Valid complete follow-up passes validation
  const res5 = canCompleteFollowUp({
    outcome: 'Spoke, interested',
    outcomeNote: 'Client agreed to GST audit scope',
    nextFollowUpDate: '2026-10-15',
    nextFollowUpPurpose: 'Send final contract for signature',
  });
  if (!res5.isValid) throw new Error(`Expected success, got error: ${res5.error}`);
  console.log('✓ Valid completion parameters pass validation');

  console.log('Fix 1 Tests Passed!\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runFix1Tests();
}
