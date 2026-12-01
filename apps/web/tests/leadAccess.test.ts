import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';
import { canEditLead, canViewAllLeads, getVisibleLeads, planOwnerChange } from '@shared/domain';
import { FollowUp, Lead, User } from '@shared/types';

console.log('--- Running Owner Change, Visibility & Edit Permission Tests ---');

function person(id: string, role: User['role'], name: string): User {
  return {
    id,
    name,
    shortName: name.split(' ')[0],
    email: `${id}@ssa.test`,
    mobile: '9876543210',
    role,
    designation: role === 'admin' ? 'Admin' : 'Consultant',
    active: true,
    avatarColor: 'bg-slate-600',
  };
}

const admin = person('admin-a', 'admin', 'Suresh Sharma');
const owner = person('owner-a', 'consultant', 'Amit Verma');
const other = person('other-a', 'consultant', 'Neha Joshi');
const assignee = person('assign-a', 'consultant', 'Rahul Mehta');

const owned: Lead = {
  id: 'lead-owned',
  companyName: 'Owned Co',
  contactPerson: 'Ravi',
  mobile: '9811111111',
  email: 'ravi@owned.test',
  city: 'Mumbai',
  source: 'Manual',
  services: ['GST'],
  priority: 'Warm',
  status: 'New',
  ownerId: owner.id,
  createdById: owner.id,
  createdAt: '2026-10-01T00:00:00.000Z',
  lastActivityAt: '2026-10-01T00:00:00.000Z',
  consecutiveNoAnswers: 0,
};
const foreign: Lead = { ...owned, id: 'lead-foreign', companyName: 'Foreign Co', ownerId: other.id, createdById: other.id };
const leads = [owned, foreign];
const pending: FollowUp = {
  id: 'fu-assigned',
  leadId: foreign.id,
  dueDate: '2026-10-12',
  type: 'Call',
  purpose: 'Call the client',
  assignedToId: assignee.id,
  createdById: other.id,
  createdAt: '2026-10-02T00:00:00.000Z',
  status: 'Pending',
  snoozeCount: 0,
};

const hidden = { ...DEFAULT_APP_SETTINGS, visibility: { consultantsCanViewOtherLeads: false } };
const shown = { ...DEFAULT_APP_SETTINGS, visibility: { consultantsCanViewOtherLeads: true } };

if (!canViewAllLeads(admin, hidden)) throw new Error('Admin must always see every lead');
const adminList = getVisibleLeads(admin, leads, hidden).map((lead) => lead.id);
const consultantOpen = getVisibleLeads(owner, leads, shown).map((lead) => lead.id);
const consultantClosed = getVisibleLeads(owner, leads, hidden).map((lead) => lead.id);
if (adminList.join() !== 'lead-owned,lead-foreign') throw new Error('Admin list must include every lead');
if (consultantOpen.join() !== 'lead-owned,lead-foreign') throw new Error('Toggle on must show other owners in the shared list');
if (consultantClosed.join() !== 'lead-owned') throw new Error('Toggle off must hide other owners from the shared list');
console.log('✓ getVisibleLeads is the single filter for admin, toggle on, and toggle off');

const kept = planOwnerChange({
  actor: admin,
  leads,
  users: [admin, owner, other, assignee],
  followUps: [pending],
  leadIds: [foreign.id],
  newOwnerId: owner.id,
  reason: 'Client asked for Amit',
  movePendingFollowUps: false,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (!kept.ok) throw new Error(kept.error);
if (kept.leads.find((lead) => lead.id === foreign.id)?.ownerId !== owner.id) throw new Error('Owner must change');
if (kept.followUps[0].assignedToId !== assignee.id) throw new Error('Pending follow-up must stay with the current assignee');
if (kept.audits[0].action !== 'Owner Changed' || kept.audits[0].oldValue !== other.name || kept.audits[0].newValue !== owner.name) {
  throw new Error('Owner change must be logged with old and new values');
}

const moved = planOwnerChange({
  actor: admin,
  leads,
  users: [admin, owner, other],
  followUps: [pending],
  leadIds: [owned.id, foreign.id],
  newOwnerId: admin.id,
  reason: 'Partner is taking the book',
  movePendingFollowUps: true,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (!moved.ok) throw new Error(moved.error);
if (moved.audits.length !== 2 || moved.audits.some((entry) => entry.action !== 'Bulk Reassign')) {
  throw new Error('Bulk reassign must write one timeline entry per lead');
}
if (moved.followUps[0].assignedToId !== admin.id) throw new Error('Ticked option must move the pending follow-up');

const noReason = planOwnerChange({
  actor: admin,
  leads,
  users: [admin, owner],
  followUps: [],
  leadIds: [owned.id],
  newOwnerId: admin.id,
  reason: '   ',
  movePendingFollowUps: false,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (noReason.ok) throw new Error('A blank reason must be rejected');
const consultantMove = planOwnerChange({
  actor: owner,
  leads,
  users: [admin, owner],
  followUps: [],
  leadIds: [owned.id],
  newOwnerId: admin.id,
  reason: 'Please',
  movePendingFollowUps: false,
  nowIso: '2026-10-09T10:00:00.000Z',
});
if (consultantMove.ok) throw new Error('A consultant must not change owners');
console.log('✓ Owner change and bulk reassign require an admin and a reason');

if (!canEditLead(admin, foreign, []).allowed) throw new Error('Admin must be able to edit any lead');
if (!canEditLead(owner, owned, []).allowed) throw new Error('Owner must be able to edit their lead');
const stranger = canEditLead(owner, foreign, []);
if (stranger.allowed) throw new Error('A consultant must not edit another consultant lead');
if (!canEditLead(assignee, foreign, [pending]).allowed) throw new Error('An assigned pending follow-up must allow the edit');
const afterDone = canEditLead(assignee, foreign, [{ ...pending, status: 'Done' }]);
if (afterDone.allowed) throw new Error('A completed follow-up must not keep edit permission');
console.log('✓ Edit permission covers admin, owner, stranger, and the assigned follow-up exception');

console.log('Owner, Visibility & Edit Permission Tests Passed!\n');
