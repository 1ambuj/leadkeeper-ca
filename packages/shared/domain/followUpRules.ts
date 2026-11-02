import { FollowUp, Lead, FollowUpOutcome, FollowUpType, ClosedReason } from '../types';
import { APP_CONFIG } from '../config/appConfig';
import { addWorkingDays } from '../utils/dateUtils';

export interface CompleteFollowUpInput {
  outcome?: FollowUpOutcome;
  outcomeNote?: string;
  nextFollowUpDate?: string;
  nextFollowUpPurpose?: string;
  closedReason?: ClosedReason;
  archiveRevisitDate?: string;
  archiveReason?: string;
}

/**
 * Validates whether a follow-up can be marked complete (Rule F07).
 * Outcome is strictly mandatory.
 */
export function canCompleteFollowUp(input: CompleteFollowUpInput): {
  isValid: boolean;
  error?: string;
} {
  if (!input.outcome) {
    return {
      isValid: false,
      error: 'Rule F07: Outcome selection is mandatory to complete a follow-up.',
    };
  }

  // Outcome-specific requirements
  switch (input.outcome) {
    case 'Spoke, interested':
      if (!input.nextFollowUpDate || !input.nextFollowUpDate.trim()) {
        return {
          isValid: false,
          error: 'Rule GR-01: Next follow-up date is required when client is interested.',
        };
      }
      break;

    case 'Asked to call later':
      if (!input.nextFollowUpDate || !input.nextFollowUpDate.trim()) {
        return {
          isValid: false,
          error: 'Please select a date to call back.',
        };
      }
      break;

    case 'Wants a proposal':
      // Proposal due date is recommended/required
      break;

    case 'Not interested':
      if (!input.closedReason) {
        return {
          isValid: false,
          error: 'Rule GR-07: A reason is mandatory when closing a lead.',
        };
      }
      break;

    case 'Not now':
      if (!input.archiveRevisitDate || !input.archiveRevisitDate.trim()) {
        return {
          isValid: false,
          error: 'Rule BR-10: Revisit date is mandatory to archive a lead.',
        };
      }
      if (!input.archiveReason || !input.archiveReason.trim()) {
        return {
          isValid: false,
          error: 'Rule GR-07: Reason is mandatory to archive a lead.',
        };
      }
      break;

    case 'No answer':
      // System automatically creates retry for next working day
      break;
  }

  return { isValid: true };
}

/**
 * Rule F07 Snooze Discipline:
 * Snoozing is allowed up to 3 times without reason.
 * The 4th snooze strictly requires a mandatory formal justification.
 */
export function canSnoozeFollowUp(
  followUp: FollowUp,
  reason?: string,
  maxLimitWithoutReason = APP_CONFIG.snoozeLimitWithoutReason
): {
  isValid: boolean;
  willBeFourthSnooze: boolean;
  nextSnoozeCount: number;
  error?: string;
} {
  const currentCount = followUp.snoozeCount || 0;
  const nextCount = currentCount + 1;
  const willBeFourthSnooze = currentCount >= maxLimitWithoutReason;

  if (willBeFourthSnooze && (!reason || !reason.trim())) {
    return {
      isValid: false,
      willBeFourthSnooze: true,
      nextSnoozeCount: nextCount,
      error: `Snoozing is limited to ${maxLimitWithoutReason} times without explanation. A mandatory reason is required for postponement #${nextCount}.`,
    };
  }

  return {
    isValid: true,
    willBeFourthSnooze,
    nextSnoozeCount: nextCount,
  };
}

/**
 * Calculates retry follow-up parameters after an unanswered call (Outcome: "No answer").
 * Auto-creates retry on the next working day (skips Sunday and configured holidays).
 * Flags an alert if consecutive unanswered calls reach the threshold (3).
 */
export function calculateNoAnswerRetry(
  currentDateStr: string,
  currentConsecutiveNoAnswers: number,
  threshold = APP_CONFIG.maxConsecutiveNoAnswersBeforeAlert
): {
  retryDate: string;
  nextAttemptCount: number;
  shouldAlertOwner: boolean;
  purpose: string;
} {
  const nextAttemptCount = currentConsecutiveNoAnswers + 1;
  // Automatically pick next working day (skips Sundays/holidays)
  const retryDate = addWorkingDays(currentDateStr, 1);
  const shouldAlertOwner = nextAttemptCount >= threshold;

  return {
    retryDate,
    nextAttemptCount,
    shouldAlertOwner,
    purpose: `Retry call after no answer (Attempt #${nextAttemptCount})`,
  };
}

/**
 * Rule GR-02: Lead ownership never changes when a follow-up is reassigned to someone else.
 */
export function preserveLeadOwnershipOnReassign(
  lead: Lead,
  newAssigneeId: string
): {
  leadOwnerId: string;
  newAssigneeId: string;
  ownershipPreserved: boolean;
} {
  return {
    leadOwnerId: lead.ownerId, // Unchanged
    newAssigneeId,
    ownershipPreserved: true,
  };
}
