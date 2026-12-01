import { AppSettings, ClosedReason, FollowUp, Lead, User } from '@shared/types';
import { canEditLead, getVisibleLeads } from '@shared/domain';
import { apiFetch } from './apiClient';

export async function getAllLeads(): Promise<Lead[]> {
  return apiFetch<Lead[]>('/api/leads');
}

export async function getLeads(actor: User, settings: AppSettings): Promise<Lead[]> {
  return getVisibleLeads(actor, await getAllLeads(), settings);
}

export async function getLeadById(
  id: string,
  actor?: User,
  settings?: AppSettings
): Promise<Lead | null> {
  try {
    const lead = await apiFetch<Lead>(`/api/leads/${id}`);
    if (actor && settings) {
      const visible = getVisibleLeads(actor, [lead], settings);
      return visible[0] ?? null;
    }
    return lead;
  } catch {
    return null;
  }
}

export async function createLead(
  leadData: Omit<Lead, 'id' | 'createdAt' | 'lastActivityAt' | 'consecutiveNoAnswers'> & {
    id?: string;
  }
): Promise<Lead> {
  return apiFetch<Lead>('/api/leads', {
    method: 'POST',
    body: JSON.stringify({
      companyName: leadData.companyName,
      contactPerson: leadData.contactPerson,
      mobile: leadData.mobile,
      email: leadData.email || '',
      pan: leadData.pan ?? null,
      city: leadData.city,
      source: leadData.source,
      referredBy: leadData.referredBy ?? null,
      services: leadData.services,
      priority: leadData.priority,
      ownerId: leadData.ownerId,
      estimatedFeePaise: leadData.estimatedFeePaise ?? null,
      expectedCloseDate: leadData.expectedCloseDate ?? null,
      statutoryDeadline: leadData.statutoryDeadline ?? null,
    }),
  });
}

export async function updateLead(
  id: string,
  updates: Partial<Lead>,
  actor: User,
  followUps: FollowUp[] = []
): Promise<Lead> {
  const current = await getLeadById(id);
  if (!current) throw new Error(`Lead with ID ${id} not found.`);
  const permission = canEditLead(actor, current, followUps);
  if (!permission.allowed) throw new Error(permission.error);

  const {
    companyName,
    contactPerson,
    mobile,
    email,
    pan,
    city,
    source,
    referredBy,
    services,
    priority,
    estimatedFeePaise,
    expectedCloseDate,
    statutoryDeadline,
  } = updates;

  return apiFetch<Lead>(`/api/leads/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...(companyName !== undefined ? { companyName } : {}),
      ...(contactPerson !== undefined ? { contactPerson } : {}),
      ...(mobile !== undefined ? { mobile } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(pan !== undefined ? { pan } : {}),
      ...(city !== undefined ? { city } : {}),
      ...(source !== undefined ? { source } : {}),
      ...(referredBy !== undefined ? { referredBy } : {}),
      ...(services !== undefined ? { services } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(estimatedFeePaise !== undefined ? { estimatedFeePaise } : {}),
      ...(expectedCloseDate !== undefined ? { expectedCloseDate } : {}),
      ...(statutoryDeadline !== undefined ? { statutoryDeadline } : {}),
    }),
  });
}

export async function closeLead(
  id: string,
  reason: ClosedReason,
  note: string | undefined,
  _actor: User,
  _followUps: FollowUp[] = []
): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}/close`, {
    method: 'POST',
    body: JSON.stringify({ reason, note: note ?? null }),
  });
}

export async function archiveLead(
  id: string,
  revisitDate: string,
  reason: string,
  _actor: User,
  _followUps: FollowUp[] = []
): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify({
      archiveRevisitDate: revisitDate,
      archiveReason: reason,
    }),
  });
}

export async function reopenLead(
  id: string,
  _restoreStatus: Lead['status'] | undefined,
  _actor: User,
  _followUps: FollowUp[] = [],
  options?: { reason: string; followUpDate: string; followUpPurpose: string }
): Promise<{ lead: Lead; followUp?: FollowUp } | Lead> {
  if (!options) {
    throw new Error('Reopen requires reason, followUpDate, and followUpPurpose.');
  }
  return apiFetch<{ lead: Lead; followUp: FollowUp }>(`/api/leads/${id}/reopen`, {
    method: 'POST',
    body: JSON.stringify(options),
  });
}

export async function changeLeadOwner(
  leadId: string,
  newOwnerId: string,
  reason: string,
  movePendingFollowUps = false
): Promise<{ lead: Lead | null; followUps: FollowUp[] }> {
  return apiFetch(`/api/leads/${leadId}/owner`, {
    method: 'POST',
    body: JSON.stringify({ newOwnerId, reason, movePendingFollowUps }),
  });
}

export async function bulkChangeLeadOwner(
  leadIds: string[],
  newOwnerId: string,
  reason: string,
  movePendingFollowUps = false
): Promise<{ leads: Lead[]; followUps: FollowUp[] }> {
  return apiFetch('/api/leads/bulk-owner', {
    method: 'POST',
    body: JSON.stringify({ leadIds, newOwnerId, reason, movePendingFollowUps }),
  });
}

/** @deprecated Owner changes go through changeLeadOwner / bulkChangeLeadOwner. */
export async function saveLeads(leads: Lead[]): Promise<Lead[]> {
  return leads;
}

export async function resetLeads(): Promise<Lead[]> {
  return getAllLeads();
}
