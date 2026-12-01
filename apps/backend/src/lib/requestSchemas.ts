import { z } from 'zod';
import { validateMobile, validatePan } from '@shared/domain';
import { FieldsValidationError } from './errors';

const leadSources = [
  'Referral',
  'Manual',
  'Website',
  'Walk-in',
  'Call',
  'Other',
] as const;

const priorities = ['Hot', 'Warm', 'Cold'] as const;

const followUpTypes = [
  'Call',
  'WhatsApp',
  'Email',
  'Meeting',
  'Send proposal',
  'Collect documents',
] as const;

const outcomes = [
  'Spoke, interested',
  'Asked to call later',
  'No answer',
  'Wants a proposal',
  'Not interested',
  'Not now',
] as const;

const consultationModes = ['Call', 'Meeting', 'Video'] as const;

/** Fields that must never be changed via PATCH /api/leads/:id. */
export const PROTECTED_LEAD_PATCH_FIELDS = [
  'ownerId',
  'owner_id',
  'status',
  'createdById',
  'created_by_id',
  'createdAt',
  'created_at',
  'closedReason',
  'closed_reason',
  'closedNote',
  'closed_note',
  'archiveRevisitDate',
  'archive_revisit_date',
  'archiveReason',
  'archive_reason',
  'previousStatus',
  'previous_status',
] as const;

/** Fields forbidden on follow-up PATCH (use complete / reassign / reschedule). */
export const FORBIDDEN_FOLLOW_UP_PATCH_FIELDS = [
  'status',
  'outcome',
  'outcomeNote',
  'outcome_note',
  'completedAt',
  'completed_at',
  'completedById',
  'completed_by_id',
  'snoozeCount',
  'snooze_count',
  'createdById',
  'created_by_id',
  'leadId',
  'lead_id',
] as const;

export function assertNoProtectedLeadPatchFields(body: Record<string, unknown>): void {
  const hit = PROTECTED_LEAD_PATCH_FIELDS.filter((key) =>
    Object.prototype.hasOwnProperty.call(body, key)
  );
  if (hit.length === 0) return;
  const fields: Record<string, string> = {};
  for (const key of hit) {
    fields[key] =
      'This field cannot be changed on PATCH /api/leads/:id. Owner and status changes need dedicated routes.';
  }
  throw new FieldsValidationError('Protected lead fields are not allowed on this route.', fields);
}

export function assertNoForbiddenFollowUpPatchFields(body: Record<string, unknown>): void {
  const hit = FORBIDDEN_FOLLOW_UP_PATCH_FIELDS.filter((key) =>
    Object.prototype.hasOwnProperty.call(body, key)
  );
  if (hit.length === 0) return;
  const fields: Record<string, string> = {};
  for (const key of hit) {
    fields[key] =
      'status and outcome can only change through complete, reassign, or reschedule routes.';
  }
  throw new FieldsValidationError('Forbidden follow-up fields on PATCH.', fields);
}

/** Shared mobile / PAN / email checks → { error, fields }. */
export function assertLeadContactFields(input: {
  mobile?: string | null;
  pan?: string | null;
  email?: string | null;
}): void {
  const fields: Record<string, string> = {};

  if (input.mobile !== undefined && input.mobile !== null) {
    const mobile = validateMobile(String(input.mobile));
    if (!mobile.isValid && mobile.error) fields.mobile = mobile.error;
  }

  if (input.pan !== undefined && input.pan !== null && String(input.pan).trim()) {
    const pan = validatePan(String(input.pan));
    if (!pan.isValid && pan.error) fields.pan = pan.error;
  }

  if (input.email !== undefined && input.email !== null && String(input.email).trim()) {
    const email = String(input.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      fields.email = 'Email must be a valid email address.';
    }
  }

  if (Object.keys(fields).length > 0) {
    throw new FieldsValidationError('Lead validation failed.', fields);
  }
}

/** Fee / close / statutory rules for create and patch. */
export function assertLeadPipelineFields(input: {
  estimatedFeePaise?: number | null;
  expectedCloseDate?: string | null;
  statutoryDeadline?: string | null;
  createdDate?: string | null;
  today?: string | null;
  isCreate?: boolean;
}): void {
  const fields: Record<string, string> = {};
  if (
    input.estimatedFeePaise != null &&
    (!Number.isInteger(input.estimatedFeePaise) || input.estimatedFeePaise < 0)
  ) {
    fields.estimatedFeePaise = 'Estimated fee must be a whole number of paise (0 or more).';
  }
  if (input.expectedCloseDate && input.createdDate && input.expectedCloseDate < input.createdDate) {
    fields.expectedCloseDate = 'Expected close date cannot be before the lead was created.';
  }
  if (input.isCreate && input.statutoryDeadline && input.today && input.statutoryDeadline < input.today) {
    fields.statutoryDeadline = 'Statutory deadline cannot be in the past when creating a lead.';
  }
  if (Object.keys(fields).length > 0) {
    throw new FieldsValidationError('Lead validation failed.', fields);
  }
}

const dateYmd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const createLeadBodySchema = z
  .object({
    companyName: z.string().min(1),
    contactPerson: z.string().min(1),
    mobile: z.string().min(1),
    email: z.string().optional().default(''),
    pan: z.string().nullable().optional(),
    city: z.string().min(1),
    source: z.enum(leadSources),
    referredBy: z.string().nullable().optional(),
    services: z.array(z.string().min(1)).min(1),
    priority: z.enum(priorities),
    ownerId: z.string().min(1),
    estimatedFeePaise: z.number().int().nonnegative().nullable().optional(),
    expectedCloseDate: dateYmd.nullable().optional(),
    statutoryDeadline: dateYmd.nullable().optional(),
  })
  .strict();

export const patchLeadBodySchema = z
  .object({
    companyName: z.string().min(1).optional(),
    contactPerson: z.string().min(1).optional(),
    mobile: z.string().min(1).optional(),
    email: z.string().optional(),
    pan: z.string().nullable().optional(),
    city: z.string().min(1).optional(),
    source: z.enum(leadSources).optional(),
    referredBy: z.string().nullable().optional(),
    services: z.array(z.string().min(1)).min(1).optional(),
    priority: z.enum(priorities).optional(),
    estimatedFeePaise: z.number().int().nonnegative().nullable().optional(),
    expectedCloseDate: dateYmd.nullable().optional(),
    statutoryDeadline: dateYmd.nullable().optional(),
  })
  .strict();

export const createFollowUpBodySchema = z
  .object({
    leadId: z.string().min(1),
    dueDate: z.string().min(1),
    dueTime: z.string().nullable().optional(),
    type: z.enum(followUpTypes),
    purpose: z.string().min(1),
    assignedToId: z.string().min(1),
  })
  .strict();

export const patchFollowUpBodySchema = z
  .object({
    dueDate: z.string().min(1).optional(),
    dueTime: z.string().nullable().optional(),
    type: z.enum(followUpTypes).optional(),
    purpose: z.string().min(1).optional(),
  })
  .strict();

export const reassignFollowUpBodySchema = z
  .object({
    newAssigneeId: z.string().min(1),
  })
  .strict();

export const completeFollowUpBodySchema = z
  .object({
    outcome: z.enum(outcomes),
    outcomeNote: z.string().nullable().optional(),
    nextFollowUpDate: z.string().nullable().optional(),
    nextFollowUpType: z.enum(followUpTypes).nullable().optional(),
    nextFollowUpPurpose: z.string().nullable().optional(),
    nextFollowUpAssigneeId: z.string().nullable().optional(),
    nextFollowUpDueTime: z.string().nullable().optional(),
    closedReason: z
      .enum(['Price', 'Went elsewhere', 'No need', 'No response', 'Other'])
      .nullable()
      .optional(),
    closedNote: z.string().nullable().optional(),
    archiveRevisitDate: z.string().nullable().optional(),
    archiveReason: z.string().nullable().optional(),
    consecutiveNoAnswers: z.number().int().nonnegative().nullable().optional(),
  })
  .strict();

export const createConsultationBodySchema = z
  .object({
    dateTime: z.string().nullable().optional(),
    mode: z.enum(consultationModes),
    attendees: z.string().optional(),
    requirementsCaptured: z.string().optional(),
    documentsReceived: z.string().optional(),
    notes: z.string().optional(),
    nextFollowUpDate: z.string().min(1),
    nextFollowUpPurpose: z.string().min(1),
    nextFollowUpType: z.enum(['Call', 'Meeting']).nullable().optional(),
    snoozeReason: z.string().nullable().optional(),
  })
  .strict();

/** Parse a strict zod body; unknown keys → 400 with fields. */
export function parseStrictBody<T>(
  schema: z.ZodType<T>,
  body: unknown,
  fallbackMessage = 'Invalid request body.'
): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) {
        fields[key] = 'Unknown field.';
      }
      continue;
    }
    const path = issue.path.join('.') || '_';
    if (!fields[path]) fields[path] = issue.message;
  }
  throw new FieldsValidationError(fallbackMessage, fields);
}
