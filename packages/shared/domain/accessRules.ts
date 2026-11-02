import { FollowUp, Lead, User } from '../types';

export type LeadAuditEntry = {
  leadId: string;
  leadName: string;
  action: string;
  details: string;
  oldValue?: string;
  newValue?: string;
};

export type AccessFailure = { ok: false; error: string };

type VisibilitySettings = { visibility: { consultantsCanViewOtherLeads: boolean } };

export function canViewAllLeads(user: User, settings: VisibilitySettings): boolean {
  return user.role === 'admin' || settings.visibility.consultantsCanViewOtherLeads === true;
}

/** One visibility rule for every list, count, and service read. */
export function getVisibleLeads(user: User, leads: Lead[], settings: VisibilitySettings): Lead[] {
  if (canViewAllLeads(user, settings)) return leads;
  return leads.filter((lead) => lead.ownerId === user.id);
}

export function canEditLead(
  user: User,
  lead: Lead,
  followUps: FollowUp[]
): { allowed: true } | { allowed: false; error: string } {
  if (user.role === 'admin') return { allowed: true };
  if (lead.ownerId === user.id) return { allowed: true };
  const assignedPending = followUps.some(
    (followUp) => followUp.leadId === lead.id && followUp.assignedToId === user.id && followUp.status === 'Pending'
  );
  if (assignedPending) return { allowed: true };
  return {
    allowed: false,
    error: 'You can view this lead, but only the owner or the assignee of a pending follow-up can change it.',
  };
}

export function planOwnerChange(input: {
  actor: User;
  leads: Lead[];
  users: User[];
  followUps: FollowUp[];
  leadIds: string[];
  newOwnerId: string;
  reason: string;
  movePendingFollowUps: boolean;
  nowIso: string;
}): AccessFailure | { ok: true; leads: Lead[]; followUps: FollowUp[]; audits: LeadAuditEntry[] } {
  if (input.actor.role !== 'admin') {
    return { ok: false, error: 'Only an Admin can change a lead owner.' };
  }
  const reason = input.reason.trim();
  if (!reason) return { ok: false, error: 'A reason is required to change the owner.' };
  if (!input.leadIds.length) return { ok: false, error: 'Select at least one lead.' };

  const newOwner = input.users.find((user) => user.id === input.newOwnerId && user.active);
  if (!newOwner) return { ok: false, error: 'The new owner must be an active user.' };

  const selected = new Set(input.leadIds);
  const missing = input.leadIds.filter((id) => !input.leads.some((lead) => lead.id === id));
  if (missing.length > 0) return { ok: false, error: 'One of the selected leads was not found.' };

  const audits: LeadAuditEntry[] = [];
  const nextLeads = input.leads.map((lead) => {
    if (!selected.has(lead.id) || lead.ownerId === newOwner.id) return lead;
    const previous = input.users.find((user) => user.id === lead.ownerId);
    audits.push({
      leadId: lead.id,
      leadName: lead.companyName,
      action: input.leadIds.length > 1 ? 'Bulk Reassign' : 'Owner Changed',
      details: `Owner changed from ${previous?.name || lead.ownerId} to ${newOwner.name}. Reason: ${reason}.${
        input.movePendingFollowUps
          ? ' Pending follow-ups moved to the new owner.'
          : ' Pending follow-ups stayed with their current assignees.'
      }`,
      oldValue: previous?.name || lead.ownerId,
      newValue: newOwner.name,
    });
    return { ...lead, ownerId: newOwner.id, lastActivityAt: input.nowIso };
  });

  if (audits.length === 0) {
    return { ok: false, error: 'Those leads already belong to the selected owner.' };
  }

  const movedLeadIds = new Set(audits.map((entry) => entry.leadId));
  const nextFollowUps = input.movePendingFollowUps
    ? input.followUps.map((followUp) =>
        movedLeadIds.has(followUp.leadId) && followUp.status === 'Pending'
          ? { ...followUp, assignedToId: newOwner.id }
          : followUp
      )
    : input.followUps;

  return { ok: true, leads: nextLeads, followUps: nextFollowUps, audits };
}
