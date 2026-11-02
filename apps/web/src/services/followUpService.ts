import { FollowUp, FollowUpOutcome, Lead, User } from '@shared/types';
import { canEditLead } from '@shared/domain';
import { INITIAL_FOLLOW_UPS } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { removeNotificationsByFollowUpId } from './notificationService';
import { toUTCISOString } from '@shared/utils/dateUtils';

const FOLLOW_UPS_STORAGE_KEY = 'ssa_follow_ups_v2';

export async function getFollowUps(): Promise<FollowUp[]> {
  return getItemAsync<FollowUp[]>(FOLLOW_UPS_STORAGE_KEY, INITIAL_FOLLOW_UPS);
}

export async function getFollowUpById(id: string): Promise<FollowUp | null> {
  const list = await getFollowUps();
  return list.find((f) => f.id === id) || null;
}

export async function getFollowUpsByLeadId(leadId: string): Promise<FollowUp[]> {
  const list = await getFollowUps();
  return list
    .filter((f) => f.leadId === leadId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getPendingFollowUpByLeadId(leadId: string): Promise<FollowUp | null> {
  const list = await getFollowUps();
  return list.find((f) => f.leadId === leadId && f.status === 'Pending') || null;
}

export async function createFollowUp(
  data: Omit<FollowUp, 'id' | 'createdAt' | 'status'> & {
    id?: string;
    status?: FollowUp['status'];
  }
): Promise<FollowUp> {
  const list = await getFollowUps();
  const nowIso = toUTCISOString();

  const newFollowUp: FollowUp = {
    ...data,
    id: data.id || crypto.randomUUID(),
    createdAt: nowIso,
    status: data.status || 'Pending',
    snoozeCount: data.snoozeCount || 0,
  };

  const updated = [newFollowUp, ...list];
  await setItemAsync<FollowUp[]>(FOLLOW_UPS_STORAGE_KEY, updated);
  return newFollowUp;
}

export async function updateFollowUp(
  id: string,
  updates: Partial<FollowUp>
): Promise<FollowUp> {
  const list = await getFollowUps();
  const index = list.findIndex((f) => f.id === id);
  if (index === -1) {
    throw new Error(`Follow-up with ID ${id} not found.`);
  }

  const updated: FollowUp = {
    ...list[index],
    ...updates,
  };

  list[index] = updated;
  await setItemAsync<FollowUp[]>(FOLLOW_UPS_STORAGE_KEY, list);
  return updated;
}

export async function completeFollowUp(
  id: string,
  outcome: FollowUpOutcome,
  outcomeNote?: string,
  completedById?: string,
  nextFollowUpId?: string
): Promise<FollowUp> {
  const nowIso = toUTCISOString();
  return updateFollowUp(id, {
    status: 'Done',
    outcome,
    outcomeNote,
    completedAt: nowIso,
    completedById,
    nextFollowUpId,
  });
}

export async function cancelPendingFollowUpsForLead(leadId: string): Promise<FollowUp[]> {
  const list = await getFollowUps();
  const cancelledIds = list.filter((f) => f.leadId === leadId && f.status === 'Pending').map((f) => f.id);
  const updated = list.map((f) => {
    if (f.leadId === leadId && f.status === 'Pending') {
      return { ...f, status: 'Cancelled' as const };
    }
    return f;
  });
  await setItemAsync<FollowUp[]>(FOLLOW_UPS_STORAGE_KEY, updated);
  for (const id of cancelledIds) {
    await removeNotificationsByFollowUpId(id);
  }
  return updated;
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
  return updateFollowUp(id, {
    assignedToId: newAssigneeId,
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
  const fu = await getFollowUpById(id);
  if (!fu) throw new Error(`Follow-up with ID ${id} not found.`);
  return updateFollowUp(id, {
    dueDate: newDueDate,
    snoozeCount: (fu.snoozeCount || 0) + 1,
    outcomeNote: snoozeReason
      ? fu.outcomeNote
        ? `${fu.outcomeNote}; Rescheduled: ${snoozeReason}`
        : `Rescheduled: ${snoozeReason}`
      : fu.outcomeNote,
  });
}

export async function saveFollowUps(followUps: FollowUp[]): Promise<FollowUp[]> {
  return setItemAsync<FollowUp[]>(FOLLOW_UPS_STORAGE_KEY, followUps);
}

export async function resetFollowUps(): Promise<FollowUp[]> {
  return setItemAsync<FollowUp[]>(FOLLOW_UPS_STORAGE_KEY, INITIAL_FOLLOW_UPS);
}
