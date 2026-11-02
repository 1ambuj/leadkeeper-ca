import { LeadStatus, FollowUpOutcome } from '../types';

/**
 * Calculates the resulting LeadStatus after completing a follow-up with a given outcome.
 */
export function nextStatusAfterOutcome(
  currentStatus: LeadStatus,
  outcome: FollowUpOutcome
): LeadStatus {
  switch (outcome) {
    case 'Wants a proposal':
      return 'Proposal pending';

    case 'Not interested':
      return 'Closed';

    case 'Not now':
      return 'Archived';

    case 'Spoke, interested':
    case 'Asked to call later':
    case 'No answer':
    default:
      // Status remains unchanged unless currently New and needs progression
      return currentStatus;
  }
}

/**
 * Calculates the resulting LeadStatus after logging a client consultation (Rule F05).
 * Moves 'New' leads to 'Consultation'. Existing stages remain preserved.
 */
export function nextStatusAfterConsultation(currentStatus: LeadStatus): LeadStatus {
  if (currentStatus === 'New') {
    return 'Consultation';
  }
  return currentStatus;
}

/**
 * Validates whether a manual or automated lead status transition is legal.
 */
export function isValidStatusTransition(
  fromStatus: LeadStatus,
  toStatus: LeadStatus
): boolean {
  if (fromStatus === toStatus) return true;

  // Closing or Archiving is allowed from any open status
  if (toStatus === 'Closed' || toStatus === 'Archived') {
    return fromStatus !== 'Converted';
  }

  // Reopening is allowed from Closed or Archived back to New / Consultation / Proposal pending
  if (fromStatus === 'Closed' || fromStatus === 'Archived') {
    return toStatus === 'New' || toStatus === 'Consultation';
  }

  const validForwardMap: Record<LeadStatus, LeadStatus[]> = {
    New: ['Consultation', 'Proposal pending', 'Closed', 'Archived'],
    Consultation: ['Proposal pending', 'Proposal sent', 'Closed', 'Archived'],
    'Proposal pending': ['Proposal sent', 'Closed', 'Archived'],
    'Proposal sent': ['Contract pending', 'Proposal pending', 'Closed', 'Archived'],
    'Contract pending': ['Converted', 'Closed', 'Archived'],
    Converted: [],
    Closed: ['New', 'Consultation'],
    Archived: ['New', 'Consultation'],
  };

  return validForwardMap[fromStatus]?.includes(toStatus) ?? false;
}
