import { SYSTEM_USER } from '../config/appConfig';
import { FollowUp, Lead, User, UserRole } from '../types';
import { isUserOnLeave } from '../utils/dateUtils';
import { validateMobile } from './validation';

export type UserAuditEntry = {
  leadId: string;
  leadName: string;
  action: string;
  details: string;
  oldValue?: string;
  newValue?: string;
};

export type RuleFailure = {
  ok: false;
  error: string;
  openLeadCount?: number;
  pendingFollowUpCount?: number;
};

export type UserDraft = {
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  designation: string;
  active?: boolean;
  shortName?: string;
};

const USERS_LEAD_ID = 'users-admin';
const USERS_LEAD_NAME = 'Users Master';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function requireAdmin(actor: User): RuleFailure | null {
  if (actor.role !== 'admin' || !actor.active) {
    return { ok: false, error: 'Only an active Admin can change users.' };
  }
  return null;
}

export function isOpenForDeactivation(status: Lead['status']): boolean {
  return status !== 'Closed' && status !== 'Converted';
}

export function otherActiveAdminCount(users: User[], userId: string): number {
  return users.filter(
    (user) => user.id !== userId && user.id !== SYSTEM_USER.id && user.role === 'admin' && user.active
  ).length;
}

export function deactivationWorkload(userId: string, leads: Lead[], followUps: FollowUp[]) {
  const openLeads = leads.filter((lead) => lead.ownerId === userId && isOpenForDeactivation(lead.status));
  const openLeadIds = new Set(openLeads.map((lead) => lead.id));
  const pendingFollowUps = followUps.filter(
    (followUp) =>
      followUp.status === 'Pending' &&
      (followUp.assignedToId === userId || openLeadIds.has(followUp.leadId))
  );
  return { openLeads, pendingFollowUps };
}

function cleanUserFields(
  draft: Pick<UserDraft, 'name' | 'email' | 'mobile' | 'designation'>,
  users: User[],
  excludeUserId?: string
): { ok: true; name: string; email: string; mobile: string; designation: string; shortName: string } | RuleFailure {
  const name = draft.name.trim();
  const email = draft.email.trim();
  const designation = draft.designation.trim();
  if (!name || !email || !designation) {
    return { ok: false, error: 'Name, email, and designation are required.' };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  const mobileCheck = validateMobile(draft.mobile);
  if (!mobileCheck.isValid) {
    return { ok: false, error: mobileCheck.error || 'Mobile number must be 10 digits.' };
  }
  const emailTaken = users.some(
    (user) => user.id !== excludeUserId && user.email.trim().toLowerCase() === email.toLowerCase()
  );
  if (emailTaken) {
    return { ok: false, error: 'That email is already used by another user.' };
  }
  return {
    ok: true,
    name,
    email,
    mobile: mobileCheck.cleanMobile,
    designation,
    shortName: name.split(' ')[0] || name,
  };
}

function wouldRemoveLastAdmin(users: User[], current: User, nextRole: UserRole, nextActive: boolean): boolean {
  const isActiveAdminNow = current.role === 'admin' && current.active;
  const staysActiveAdmin = nextRole === 'admin' && nextActive;
  if (!isActiveAdminNow || staysActiveAdmin) return false;
  return otherActiveAdminCount(users, current.id) === 0;
}

export function planCreateUser(
  actor: User,
  draft: UserDraft,
  users: User[]
): RuleFailure | { ok: true; draft: Required<Pick<UserDraft, 'name' | 'email' | 'mobile' | 'role' | 'designation' | 'active' | 'shortName'>>; audits: UserAuditEntry[] } {
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const cleaned = cleanUserFields(draft, users);
  if (!cleaned.ok) return cleaned;
  const role = draft.role;
  const active = draft.active !== false;
  return {
    ok: true,
    draft: {
      name: cleaned.name,
      shortName: draft.shortName?.trim() || cleaned.shortName,
      email: cleaned.email,
      mobile: cleaned.mobile,
      role,
      designation: cleaned.designation,
      active,
    },
    audits: [
      {
        leadId: USERS_LEAD_ID,
        leadName: USERS_LEAD_NAME,
        action: 'User Created',
        details: `New user "${cleaned.name}" (${role}) added.`,
        oldValue: undefined,
        newValue: `${cleaned.name} | ${cleaned.email} | ${role} | active: ${active}`,
      },
    ],
  };
}

export function planUpdateUser(
  actor: User,
  users: User[],
  userId: string,
  updates: Partial<User>
): RuleFailure | { ok: true; user: User; audits: UserAuditEntry[] } {
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const current = users.find((user) => user.id === userId);
  if (!current) return { ok: false, error: 'User not found.' };

  const nextRole = updates.role ?? current.role;
  const nextActive = updates.active ?? current.active;
  if (wouldRemoveLastAdmin(users, current, nextRole, nextActive)) {
    return { ok: false, error: 'At least one active Admin must always exist.' };
  }

  const cleaned = cleanUserFields(
    {
      name: updates.name ?? current.name,
      email: updates.email ?? current.email,
      mobile: updates.mobile ?? current.mobile,
      designation: updates.designation ?? current.designation,
    },
    users,
    current.id
  );
  if (!cleaned.ok) return cleaned;

  const next: User = {
    ...current,
    name: cleaned.name,
    shortName: updates.shortName?.trim() || cleaned.shortName,
    email: cleaned.email,
    mobile: cleaned.mobile,
    designation: cleaned.designation,
    role: nextRole,
    active: nextActive,
  };

  const audits: UserAuditEntry[] = [];
  if (current.role !== next.role) {
    audits.push({
      leadId: USERS_LEAD_ID,
      leadName: USERS_LEAD_NAME,
      action: 'Role Changed',
      details: `Role for ${next.name} changed from ${current.role} to ${next.role}.`,
      oldValue: current.role,
      newValue: next.role,
    });
  }
  if (current.active !== next.active) {
    audits.push({
      leadId: USERS_LEAD_ID,
      leadName: USERS_LEAD_NAME,
      action: next.active ? 'User Reactivated' : 'User Deactivated',
      details: next.active ? `${next.name} was reactivated.` : `${next.name} was deactivated.`,
      oldValue: `active: ${current.active}`,
      newValue: `active: ${next.active}`,
    });
  }

  const profileChanged =
    current.name !== next.name ||
    current.email !== next.email ||
    current.mobile !== next.mobile ||
    current.designation !== next.designation;
  if (profileChanged) {
    audits.push({
      leadId: USERS_LEAD_ID,
      leadName: USERS_LEAD_NAME,
      action: 'User Updated',
      details: `Profile updated for ${next.name}.`,
      oldValue: `${current.name} | ${current.email} | ${current.mobile} | ${current.designation}`,
      newValue: `${next.name} | ${next.email} | ${next.mobile} | ${next.designation}`,
    });
  }

  return { ok: true, user: next, audits };
}

function leaveRangesOverlap(fromA: string, toA: string, fromB: string, toB: string): boolean {
  return fromA <= toB && fromB <= toA;
}

export function planStartLeave(
  actor: User,
  users: User[],
  userId: string,
  fromDate: string,
  toDate: string,
  backupUserId: string
): RuleFailure | { ok: true; user: User; audits: UserAuditEntry[] } {
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const user = users.find((item) => item.id === userId);
  if (!user) return { ok: false, error: 'User not found.' };
  if (!user.active) return { ok: false, error: 'An inactive user cannot be marked on leave.' };
  if (!fromDate || !toDate) return { ok: false, error: 'Leave from and to dates are required.' };
  if (fromDate > toDate) return { ok: false, error: 'Leave from date cannot be after the to date.' };
  if (!backupUserId || backupUserId === userId) {
    return { ok: false, error: 'The backup must be a different person.' };
  }
  const backup = users.find((item) => item.id === backupUserId);
  if (!backup || !backup.active) {
    return { ok: false, error: 'The backup must be an active user.' };
  }
  if (backup.onLeaveFrom && backup.onLeaveTo && leaveRangesOverlap(fromDate, toDate, backup.onLeaveFrom, backup.onLeaveTo)) {
    return { ok: false, error: `${backup.name} is on leave during that period. Choose someone who is working.` };
  }

  const next: User = { ...user, onLeaveFrom: fromDate, onLeaveTo: toDate, backupUserId };
  const previous = user.onLeaveFrom && user.onLeaveTo ? `${user.onLeaveFrom} to ${user.onLeaveTo}` : 'Not on leave';
  return {
    ok: true,
    user: next,
    audits: [
      {
        leadId: USERS_LEAD_ID,
        leadName: USERS_LEAD_NAME,
        action: 'Leave Started',
        details: `${user.name} is on leave from ${fromDate} to ${toDate}. Backup: ${backup.name}.`,
        oldValue: previous,
        newValue: `${fromDate} to ${toDate}, backup ${backup.name}`,
      },
    ],
  };
}

export function planEndLeave(
  actor: User,
  users: User[],
  userId: string
): RuleFailure | { ok: true; user: User; audits: UserAuditEntry[] } {
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const user = users.find((item) => item.id === userId);
  if (!user) return { ok: false, error: 'User not found.' };
  if (!user.onLeaveFrom && !user.onLeaveTo && !user.backupUserId) {
    return { ok: false, error: 'This user is not on leave.' };
  }
  const next: User = { ...user, onLeaveFrom: undefined, onLeaveTo: undefined, backupUserId: undefined };
  return {
    ok: true,
    user: next,
    audits: [
      {
        leadId: USERS_LEAD_ID,
        leadName: USERS_LEAD_NAME,
        action: 'Leave Ended',
        details: `Leave ended for ${user.name}.`,
        oldValue: user.onLeaveFrom && user.onLeaveTo ? `${user.onLeaveFrom} to ${user.onLeaveTo}` : 'On leave',
        newValue: 'Not on leave',
      },
    ],
  };
}

export function planUserDeactivation(input: {
  actor: User;
  users: User[];
  leads: Lead[];
  followUps: FollowUp[];
  userId: string;
  newOwnerId?: string;
  nowIso: string;
}): RuleFailure | { ok: true; users: User[]; leads: Lead[]; followUps: FollowUp[]; audits: UserAuditEntry[] } {
  const { actor, users, leads, followUps, userId, newOwnerId, nowIso } = input;
  const denied = requireAdmin(actor);
  if (denied) return denied;
  const target = users.find((user) => user.id === userId);
  if (!target) return { ok: false, error: 'User not found.' };
  if (!target.active) return { ok: false, error: 'This user is already inactive.' };
  if (target.role === 'admin' && otherActiveAdminCount(users, target.id) === 0) {
    return { ok: false, error: 'At least one active Admin must always exist.' };
  }

  const { openLeads, pendingFollowUps } = deactivationWorkload(userId, leads, followUps);
  if ((openLeads.length > 0 || pendingFollowUps.length > 0) && !newOwnerId) {
    return {
      ok: false,
      error: `Cannot deactivate ${target.name}: they own ${openLeads.length} open lead(s) and have ${pendingFollowUps.length} pending follow-up(s). Choose a new owner.`,
      openLeadCount: openLeads.length,
      pendingFollowUpCount: pendingFollowUps.length,
    };
  }

  let nextOwner: User | undefined;
  if (newOwnerId && (openLeads.length > 0 || pendingFollowUps.length > 0)) {
    nextOwner = users.find((user) => user.id === newOwnerId && user.active && user.id !== userId);
    if (!nextOwner) {
      return { ok: false, error: 'The new owner must be a different active user.' };
    }
  }

  const openLeadIds = new Set(openLeads.map((lead) => lead.id));
  const movedFollowUpIds = new Set(pendingFollowUps.map((followUp) => followUp.id));
  const nextLeads = leads.map((lead) =>
    openLeadIds.has(lead.id) && nextOwner ? { ...lead, ownerId: nextOwner.id, lastActivityAt: nowIso } : lead
  );
  const nextFollowUps = followUps.map((followUp) =>
    movedFollowUpIds.has(followUp.id) && nextOwner ? { ...followUp, assignedToId: nextOwner.id } : followUp
  );
  const nextUsers = users.map((user) => (user.id === userId ? { ...user, active: false } : user));

  const audits: UserAuditEntry[] = [];
  if (nextOwner) {
    for (const lead of openLeads) {
      audits.push({
        leadId: lead.id,
        leadName: lead.companyName,
        action: 'Owner Reassigned',
        details: `Open lead moved from ${target.name} to ${nextOwner.name} because ${target.name} was deactivated.`,
        oldValue: target.name,
        newValue: nextOwner.name,
      });
    }
    for (const followUp of pendingFollowUps) {
      if (followUp.assignedToId === nextOwner.id) continue;
      const lead = leads.find((item) => item.id === followUp.leadId);
      const previousAssignee = users.find((user) => user.id === followUp.assignedToId);
      audits.push({
        leadId: followUp.leadId,
        leadName: lead?.companyName || 'Lead',
        action: 'Follow-up Reassigned',
        details: `Pending follow-up moved to ${nextOwner.name} because ${target.name} was deactivated.`,
        oldValue: previousAssignee?.name || followUp.assignedToId,
        newValue: nextOwner.name,
      });
    }
  }
  audits.push({
    leadId: USERS_LEAD_ID,
    leadName: USERS_LEAD_NAME,
    action: 'User Deactivated',
    details: nextOwner
      ? `${target.name} was deactivated after open leads and pending follow-ups moved to ${nextOwner.name}.`
      : `${target.name} was deactivated.`,
    oldValue: 'active: true',
    newValue: 'active: false',
  });

  return { ok: true, users: nextUsers, leads: nextLeads, followUps: nextFollowUps, audits };
}

export function resolveReminderRecipient(
  users: User[],
  targetUserId: string,
  today: string
): { userId: string; coveringName?: string } {
  const target = users.find((user) => user.id === targetUserId);
  if (!target?.backupUserId || !isUserOnLeave(target, today.slice(0, 10))) {
    return { userId: targetUserId };
  }
  const backup = users.find((user) => user.id === target.backupUserId && user.active);
  if (!backup || backup.id === target.id) return { userId: targetUserId };
  return { userId: backup.id, coveringName: target.name };
}
