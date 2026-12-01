import { FollowUp, FollowUpOutcome, Lead, User } from '@shared/types';
import { canEditLead } from '@shared/domain';
import { apiFetch } from './apiClient';
import { removeNotificationsByFollowUpId } from './notificationService';

export async function getFollowUps(): Promise<FollowUp[]> {
  return apiFetch<FollowUp[]>('/api/follow-ups');
}

export async function getFollowUpById(id: string): Promise<FollowUp | null> {
  try {
    return await apiFetch<FollowUp>(`/api/follow-ups/${id}`);
  } catch {
    return null;
  }
}

export async function getFollowUpsByLeadId(leadId: string): Promise<FollowUp[]> {
  return apiFetch<FollowUp[]>(`/api/follow-ups?leadId=${encodeURIComponent(leadId)}`);
}

export async function getPendingFollowUpByLeadId(leadId: string): Promise<FollowUp | null> {
  const list = await getFollowUpsByLeadId(leadId);
  return list.find((f) => f.status === 'Pending') || null;
}

export async function createFollowUp(
  data: Omit<FollowUp, 'id' | 'createdAt' | 'status'> & {
    id?: string;
    status?: FollowUp['status'];
  }
): Promise<FollowUp> {
  return apiFetch<FollowUp>('/api/follow-ups', {
    method: 'POST',
    body: JSON.stringify({
      leadId: data.leadId,
      dueDate: data.dueDate,
      dueTime: data.dueTime ?? null,
      type: data.type,
      purpose: data.purpose,
      assignedToId: data.assignedToId,
    }),
  });
}

export async function updateFollowUp(
  id: string,
  updates: Partial<FollowUp>
): Promise<FollowUp> {
  return apiFetch<FollowUp>(`/api/follow-ups/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...(updates.dueDate !== undefined ? { dueDate: updates.dueDate } : {}),
      ...(updates.dueTime !== undefined ? { dueTime: updates.dueTime } : {}),
      ...(updates.type !== undefined ? { type: updates.type } : {}),
      ...(updates.purpose !== undefined ? { purpose: updates.purpose } : {}),
    }),
  });
}

export type CompleteFollowUpApiInput = {
  outcome: FollowUpOutcome;
  outcomeNote?: string;
  nextFollowUpDate?: string;
  nextFollowUpType?: FollowUp['type'];
  nextFollowUpPurpose?: string;
  nextFollowUpAssigneeId?: string;
  nextFollowUpDueTime?: string;
  closedReason?: string;
  closedNote?: string;
  archiveRevisitDate?: string;
  archiveReason?: string;
  consecutiveNoAnswers?: number;
};

export async function completeFollowUpApi(
  id: string,
  body: CompleteFollowUpApiInput
): Promise<{
  completedFollowUp: FollowUp;
  nextFollowUp: FollowUp | null;
  lead: Lead;
}> {
  return apiFetch(`/api/follow-ups/${id}/complete`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/** Legacy signature used by older AppContext paths — prefer completeFollowUpApi. */
export async function completeFollowUp(
  id: string,
  outcome: FollowUpOutcome,
  outcomeNote?: string,
  _completedById?: string,
  _nextFollowUpId?: string
): Promise<FollowUp> {
  const result = await completeFollowUpApi(id, { outcome, outcomeNote });
  return result.completedFollowUp;
}

export async function cancelPendingFollowUpsForLead(leadId: string): Promise<FollowUp[]> {
  // Close/archive/complete endpoints cancel pending FUs server-side.
  // Keep a client refresh helper for UI state.
  const all = await getFollowUps();
  const pending = all.filter((f) => f.leadId === leadId && f.status === 'Pending');
  for (const fu of pending) {
    await removeNotificationsByFollowUpId(fu.id).catch(() => undefined);
  }
  return getFollowUps();
}

export async function reassignFollowUp(
  id: string,
  newAssigneeId: string,
  actor: User,
  lead: Lead,
  followUps: FollowUp[]
): Promise<FollowUp> {
  const permission = canEditLead(actor, lead, followUps);
  if (!permission.allowed) throw new Error(permission.error);
  return apiFetch<FollowUp>(`/api/follow-ups/${id}/reassign`, {
    method: 'POST',
    body: JSON.stringify({ newAssigneeId }),
  });
}

export async function rescheduleFollowUp(
  id: string,
  newDueDate: string,
  snoozeReason: string | undefined,
  actor: User,
  lead: Lead,
  followUps: FollowUp[]
): Promise<FollowUp> {
  const permission = canEditLead(actor, lead, followUps);
  if (!permission.allowed) throw new Error(permission.error);
  return apiFetch<FollowUp>(`/api/follow-ups/${id}/reschedule`, {
    method: 'POST',
    body: JSON.stringify({
      dueDate: newDueDate,
      snoozeReason: snoozeReason ?? null,
    }),
  });
}

export async function saveFollowUps(followUps: FollowUp[]): Promise<FollowUp[]> {
  return followUps;
}

export async function resetFollowUps(): Promise<FollowUp[]> {
  return getFollowUps();
}
