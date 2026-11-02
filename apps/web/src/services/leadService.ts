import { AppSettings, FollowUp, Lead, ClosedReason, User } from '@shared/types';
import { INITIAL_LEADS } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '@shared/utils/dateUtils';
import { canEditLead, getVisibleLeads } from '@shared/domain';

const LEADS_STORAGE_KEY = 'ssa_leads_v2';

export async function getAllLeads(): Promise<Lead[]> {
  return getItemAsync<Lead[]>(LEADS_STORAGE_KEY, INITIAL_LEADS);
}

/** Caller-facing read. A consultant cannot receive another owner's leads when the setting is off. */
export async function getLeads(actor: User, settings: AppSettings): Promise<Lead[]> {
  return getVisibleLeads(actor, await getAllLeads(), settings);
}

export async function getLeadById(id: string, actor?: User, settings?: AppSettings): Promise<Lead | null> {
  const leads = actor && settings ? await getLeads(actor, settings) : await getAllLeads();
  return leads.find((l) => l.id === id) || null;
}

export async function createLead(
  leadData: Omit<Lead, 'id' | 'createdAt' | 'lastActivityAt' | 'consecutiveNoAnswers'> & {
    id?: string;
  }
): Promise<Lead> {
  const leads = await getAllLeads();
  const nowIso = toUTCISOString();

  const newLead: Lead = {
    ...leadData,
    id: leadData.id || crypto.randomUUID(),
    createdAt: nowIso,
    lastActivityAt: nowIso,
    consecutiveNoAnswers: 0,
  };

  const updated = [newLead, ...leads];
  await setItemAsync<Lead[]>(LEADS_STORAGE_KEY, updated);
  return newLead;
}

export async function updateLead(
  id: string,
  updates: Partial<Lead>,
  actor: User,
  followUps: FollowUp[] = []
): Promise<Lead> {
  const leads = await getAllLeads();
  const index = leads.findIndex((l) => l.id === id);
  if (index === -1) {
    throw new Error(`Lead with ID ${id} not found.`);
  }

  const permission = canEditLead(actor, leads[index], followUps);
  if (!permission.allowed) {
    throw new Error(permission.error);
  }
  if (updates.ownerId && updates.ownerId !== leads[index].ownerId && actor.role !== 'admin') {
    throw new Error('Only an Admin can change the lead owner.');
  }

  const updatedLead: Lead = {
    ...leads[index],
    ...updates,
    lastActivityAt: updates.lastActivityAt || toUTCISOString(),
  };

  leads[index] = updatedLead;
  await setItemAsync<Lead[]>(LEADS_STORAGE_KEY, leads);
  return updatedLead;
}

export async function closeLead(
  id: string,
  reason: ClosedReason,
  note: string | undefined,
  actor: User,
  followUps: FollowUp[] = []
): Promise<Lead> {
  return updateLead(id, {
    status: 'Closed',
    closedReason: reason,
    closedNote: note,
    lastActivityAt: toUTCISOString(),
  }, actor, followUps);
}

export async function archiveLead(
  id: string,
  revisitDate: string,
  reason: string,
  actor: User,
  followUps: FollowUp[] = []
): Promise<Lead> {
  const currentLead = await getLeadById(id);
  return updateLead(id, {
    status: 'Archived',
    previousStatus: currentLead?.status,
    archiveRevisitDate: revisitDate,
    archiveReason: reason,
    lastActivityAt: toUTCISOString(),
  }, actor, followUps);
}

export async function reopenLead(
  id: string,
  restoreStatus: Lead['status'] | undefined,
  actor: User,
  followUps: FollowUp[] = []
): Promise<Lead> {
  const currentLead = await getLeadById(id);
  const targetStatus = restoreStatus || currentLead?.previousStatus || 'New';
  return updateLead(id, {
    status: targetStatus,
    previousStatus: undefined,
    closedReason: undefined,
    closedNote: undefined,
    archiveRevisitDate: undefined,
    archiveReason: undefined,
    lastActivityAt: toUTCISOString(),
  }, actor, followUps);
}

export async function saveLeads(leads: Lead[]): Promise<Lead[]> {
  return setItemAsync<Lead[]>(LEADS_STORAGE_KEY, leads);
}

export async function resetLeads(): Promise<Lead[]> {
  return setItemAsync<Lead[]>(LEADS_STORAGE_KEY, INITIAL_LEADS);
}
