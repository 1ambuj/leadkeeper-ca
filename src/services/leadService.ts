import { Lead, ClosedReason } from '../types';
import { INITIAL_LEADS } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '../utils/dateUtils';

const LEADS_STORAGE_KEY = 'ssa_leads_v2';

export async function getLeads(): Promise<Lead[]> {
  return getItemAsync<Lead[]>(LEADS_STORAGE_KEY, INITIAL_LEADS);
}

export async function getLeadById(id: string): Promise<Lead | null> {
  const leads = await getLeads();
  return leads.find((l) => l.id === id) || null;
}

export async function createLead(
  leadData: Omit<Lead, 'id' | 'createdAt' | 'lastActivityAt' | 'consecutiveNoAnswers'> & {
    id?: string;
  }
): Promise<Lead> {
  const leads = await getLeads();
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

export async function updateLead(id: string, updates: Partial<Lead>): Promise<Lead> {
  const leads = await getLeads();
  const index = leads.findIndex((l) => l.id === id);
  if (index === -1) {
    throw new Error(`Lead with ID ${id} not found.`);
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
  note?: string
): Promise<Lead> {
  return updateLead(id, {
    status: 'Closed',
    closedReason: reason,
    closedNote: note,
    lastActivityAt: toUTCISOString(),
  });
}

export async function archiveLead(
  id: string,
  revisitDate: string,
  reason: string
): Promise<Lead> {
  const currentLead = await getLeadById(id);
  return updateLead(id, {
    status: 'Archived',
    previousStatus: currentLead?.status,
    archiveRevisitDate: revisitDate,
    archiveReason: reason,
    lastActivityAt: toUTCISOString(),
  });
}

export async function reopenLead(id: string, restoreStatus?: Lead['status']): Promise<Lead> {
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
  });
}

export async function resetLeads(): Promise<Lead[]> {
  return setItemAsync<Lead[]>(LEADS_STORAGE_KEY, INITIAL_LEADS);
}
