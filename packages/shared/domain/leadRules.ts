import { Lead, FollowUp, ClosedReason, Priority, AppSettings } from '../types';
import { APP_CONFIG } from '../config/appConfig';
import { validateMobile, validatePan, checkDuplicates } from './validation';

export interface LeadCreationInput {
  companyName: string;
  contactPerson: string;
  mobile: string;
  email?: string;
  pan?: string;
  city?: string;
  followUpDate: string;
  followUpPurpose: string;
  duplicateOverrideReason?: string;
  existingLeads: Lead[];
}

/**
 * Validates whether a new lead can be created according to firm rules (GR-01, GR-06, F02).
 */
export function canCreateLead(input: LeadCreationInput): {
  isValid: boolean;
  cleanMobile: string;
  error?: string;
  duplicates: Lead[];
} {
  // 1. Mobile validation
  const mobileRes = validateMobile(input.mobile);
  if (!mobileRes.isValid) {
    return { isValid: false, cleanMobile: mobileRes.cleanMobile, error: mobileRes.error, duplicates: [] };
  }

  // 2. PAN validation
  const panRes = validatePan(input.pan);
  if (!panRes.isValid) {
    return { isValid: false, cleanMobile: mobileRes.cleanMobile, error: panRes.error, duplicates: [] };
  }

  // 3. Mandatory Company Name
  if (!input.companyName || !input.companyName.trim()) {
    return { isValid: false, cleanMobile: mobileRes.cleanMobile, error: 'Company or client name is required.', duplicates: [] };
  }

  // 4. Rule GR-01: Every open lead must have a next follow-up date and purpose
  if (!input.followUpDate || !input.followUpDate.trim()) {
    return {
      isValid: false,
      cleanMobile: mobileRes.cleanMobile,
      error: 'Rule GR-01: Next follow-up date is MANDATORY for all open leads.',
      duplicates: [],
    };
  }

  if (!input.followUpPurpose || !input.followUpPurpose.trim()) {
    return {
      isValid: false,
      cleanMobile: mobileRes.cleanMobile,
      error: 'Rule GR-01: Follow-up purpose is mandatory.',
      duplicates: [],
    };
  }

  // 5. Duplicate Check
  const duplicates = checkDuplicates(
    input.existingLeads,
    input.mobile,
    input.email,
    input.pan
  );

  if (duplicates.length > 0 && (!input.duplicateOverrideReason || !input.duplicateOverrideReason.trim())) {
    return {
      isValid: false,
      cleanMobile: mobileRes.cleanMobile,
      error: `Duplicate lead detected with matching mobile/email/PAN: "${duplicates[0].companyName}". Provide an override reason to create anyway.`,
      duplicates,
    };
  }

  return { isValid: true, cleanMobile: mobileRes.cleanMobile, duplicates };
}

/**
 * Rule GR-01 Safety Net:
 * Checks whether an open lead has NO pending next follow-up.
 */
export function checkNoNextStep(lead: Lead, followUps: FollowUp[]): boolean {
  if (lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') {
    return false;
  }
  const hasPending = followUps.some((f) => f.leadId === lead.id && f.status === 'Pending');
  return !hasPending;
}

/**
 * Checks whether a lead has exceeded SLA inactivity thresholds (Stale Lead Rule).
 * Limits default: Hot 3 days, Warm 7 days, Cold 30 days.
 */
export function isLeadStale(
  lead: Lead,
  currentDateStr: string,
  staleLimits: AppSettings['staleLimits'] = APP_CONFIG.staleLimits
): boolean {
  if (lead.status === 'Closed' || lead.status === 'Archived' || lead.status === 'Converted') {
    return false;
  }

  const lastActivityTime = new Date(lead.lastActivityAt || lead.createdAt).getTime();
  const currentTime = new Date(currentDateStr).getTime();
  const diffDays = Math.floor((currentTime - lastActivityTime) / (1000 * 60 * 60 * 24));

  const limitDays = staleLimits[lead.priority] ?? 7;
  return diffDays > limitDays;
}

/**
 * Rule GR-07: A reason is mandatory when closing a lead.
 */
export function canCloseLead(reason?: ClosedReason): {
  isValid: boolean;
  error?: string;
} {
  if (!reason) {
    return {
      isValid: false,
      error: 'Rule GR-07: A reason is mandatory when closing a lead.',
    };
  }
  return { isValid: true };
}

/**
 * Rule GR-07 & BR-10:
 * Archiving requires both a mandatory revisit date and a mandatory reason.
 */
export function canArchiveLead(
  revisitDate?: string,
  reason?: string
): {
  isValid: boolean;
  error?: string;
} {
  if (!revisitDate || !revisitDate.trim()) {
    return {
      isValid: false,
      error: 'Rule BR-10: Revisit date is mandatory to archive a lead.',
    };
  }
  if (!reason || !reason.trim()) {
    return {
      isValid: false,
      error: 'Rule GR-07: Reason is mandatory to archive a lead.',
    };
  }
  return { isValid: true };
}

/**
 * Rule GR-07 & GR-01:
 * Reopening requires a mandatory reason AND a mandatory new follow-up date and purpose.
 */
export function canReopenLead(
  reason?: string,
  followUpDate?: string,
  followUpPurpose?: string
): {
  isValid: boolean;
  error?: string;
} {
  if (!reason || !reason.trim()) {
    return {
      isValid: false,
      error: 'Rule GR-07: Reason is mandatory to reopen a lead.',
    };
  }
  if (!followUpDate || !followUpDate.trim()) {
    return {
      isValid: false,
      error: 'Rule GR-01: A mandatory next follow-up date must be scheduled upon reopening.',
    };
  }
  if (!followUpPurpose || !followUpPurpose.trim()) {
    return {
      isValid: false,
      error: 'Rule GR-01: A follow-up purpose must be specified upon reopening.',
    };
  }
  return { isValid: true };
}

/**
 * Safety Net Check:
 * Checks if an archived lead has reached or passed its scheduled revisit date.
 */
export function shouldReactivateArchivedLead(lead: Lead, currentDateStr: string): boolean {
  if (lead.status !== 'Archived' || !lead.archiveRevisitDate) {
    return false;
  }
  const revisitTime = new Date(lead.archiveRevisitDate).getTime();
  const currentTime = new Date(currentDateStr).getTime();
  return currentTime >= revisitTime;
}
