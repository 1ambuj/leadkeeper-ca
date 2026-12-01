import { canEditLead } from '@shared/domain';
import type { FollowUp, Lead, User, UserRole } from '@shared/types';
import { pool } from '../db/pool';
import { getLeadRowById } from '../modules/leads/leads.service';
import type { VisibilityActor } from './visibleLeads';

const EDIT_DENIED_MESSAGE =
  'You can view this lead, but only the owner or the assignee of a pending follow-up can change it.';

export type LeadEditDecision =
  | { status: 'not_found' }
  | { status: 'forbidden'; error: string }
  | { status: 'allowed'; lead: Record<string, unknown> };

function actorAsUser(actor: VisibilityActor): User {
  return {
    id: actor.id,
    name: '',
    shortName: '',
    email: '',
    mobile: '',
    role: actor.role as UserRole,
    designation: '',
    active: true,
    avatarColor: '',
  };
}

function mapDbLead(row: Record<string, unknown>): Lead {
  return {
    id: String(row.id),
    companyName: String(row.company_name ?? ''),
    contactPerson: String(row.contact_person ?? ''),
    mobile: String(row.mobile ?? ''),
    email: String(row.email ?? ''),
    pan: row.pan != null ? String(row.pan) : undefined,
    city: String(row.city ?? ''),
    source: row.source as Lead['source'],
    referredBy: row.referred_by != null ? String(row.referred_by) : undefined,
    services: Array.isArray(row.services) ? (row.services as string[]) : [],
    priority: row.priority as Lead['priority'],
    status: row.status as Lead['status'],
    ownerId: String(row.owner_id),
    createdById: String(row.created_by_id),
    createdAt: String(row.created_at ?? ''),
    lastActivityAt: String(row.last_activity_at ?? ''),
    consecutiveNoAnswers: Number(row.consecutive_no_answers ?? 0),
  };
}

function mapDbFollowUp(row: Record<string, unknown>): FollowUp {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    dueDate: String(row.due_date),
    dueTime: row.due_time != null ? String(row.due_time) : undefined,
    type: row.type as FollowUp['type'],
    purpose: String(row.purpose ?? ''),
    assignedToId: String(row.assigned_to_id),
    createdById: String(row.created_by_id),
    createdAt: String(row.created_at ?? ''),
    status: row.status as FollowUp['status'],
    snoozeCount: Number(row.snooze_count ?? 0),
  };
}

/**
 * Visibility first (404 if hidden), then shared canEditLead (403 if view-only).
 * Keep this as the single server edit gate for lead-related writes.
 */
export async function resolveLeadEditAccess(
  leadId: string,
  viewer: VisibilityActor
): Promise<LeadEditDecision> {
  const lead = await getLeadRowById(leadId, viewer);
  if (!lead) return { status: 'not_found' };

  const fuResult = await pool.query(
    `SELECT * FROM follow_ups WHERE lead_id = $1`,
    [leadId]
  );
  const followUps = fuResult.rows.map((row) =>
    mapDbFollowUp(row as Record<string, unknown>)
  );
  const check = canEditLead(
    actorAsUser(viewer),
    mapDbLead(lead as Record<string, unknown>),
    followUps
  );
  if (!check.allowed) {
    return { status: 'forbidden', error: check.error || EDIT_DENIED_MESSAGE };
  }
  return { status: 'allowed', lead: lead as Record<string, unknown> };
}

/** Pure helper for unit tests — mirrors canEditLead with minimal actor/lead shapes. */
export function evaluateCanEditLead(input: {
  role: UserRole;
  userId: string;
  ownerId: string;
  pendingAssigneeIds: string[];
}): { allowed: true } | { allowed: false; error: string } {
  const lead = mapDbLead({
    id: 'lead-1',
    company_name: 'Test',
    contact_person: 'X',
    mobile: '9876543210',
    email: 't@example.com',
    city: 'Mumbai',
    source: 'Manual',
    services: ['GST'],
    priority: 'Warm',
    status: 'New',
    owner_id: input.ownerId,
    created_by_id: input.ownerId,
    created_at: '2026-01-01',
    last_activity_at: '2026-01-01',
    consecutive_no_answers: 0,
  });
  const followUps = input.pendingAssigneeIds.map((assignedToId, i) =>
    mapDbFollowUp({
      id: `fu-${i}`,
      lead_id: lead.id,
      due_date: '2026-10-15',
      type: 'Call',
      purpose: 'Call',
      assigned_to_id: assignedToId,
      created_by_id: input.ownerId,
      created_at: '2026-01-01',
      status: 'Pending',
      snooze_count: 0,
    })
  );
  return canEditLead(actorAsUser({ id: input.userId, role: input.role }), lead, followUps);
}

export { EDIT_DENIED_MESSAGE };
