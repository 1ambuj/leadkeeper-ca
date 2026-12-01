import { FollowUp, Lead, User } from '@shared/types';
import { SYSTEM_USER } from '@shared/config/appConfig';
import { apiFetch } from './apiClient';
import { bulkChangeLeadOwner } from './leadService';

export async function getUsers(): Promise<User[]> {
  return apiFetch<User[]>('/api/users');
}

export async function getUserById(id: string): Promise<User | null> {
  if (id === 'system' || id === SYSTEM_USER.id) {
    return SYSTEM_USER;
  }
  const users = await getUsers();
  return users.find((u) => u.id === id) || null;
}

/** Session identity comes from /api/auth/me — kept for API compatibility. */
export async function getCurrentUserId(): Promise<string> {
  return '';
}

export async function setCurrentUserId(userId: string): Promise<string> {
  return userId;
}

export async function createUser(user: User): Promise<User> {
  return apiFetch<User>('/api/users', {
    method: 'POST',
    body: JSON.stringify({
      name: user.name,
      shortName: user.shortName,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      designation: user.designation,
      active: user.active,
      avatarColor: user.avatarColor,
      backupUserId: user.backupUserId ?? null,
      onLeaveFrom: user.onLeaveFrom ?? null,
      onLeaveTo: user.onLeaveTo ?? null,
    }),
  });
}

export async function updateUser(id: string, updates: Partial<User>): Promise<User> {
  return apiFetch<User>(`/api/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...(updates.name !== undefined ? { name: updates.name } : {}),
      ...(updates.shortName !== undefined ? { shortName: updates.shortName } : {}),
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      ...(updates.mobile !== undefined ? { mobile: updates.mobile } : {}),
      ...(updates.role !== undefined ? { role: updates.role } : {}),
      ...(updates.designation !== undefined ? { designation: updates.designation } : {}),
      ...(updates.active !== undefined ? { active: updates.active } : {}),
      ...(updates.avatarColor !== undefined ? { avatarColor: updates.avatarColor } : {}),
      ...(updates.backupUserId !== undefined
        ? { backupUserId: updates.backupUserId ?? null }
        : {}),
      ...(updates.onLeaveFrom !== undefined
        ? { onLeaveFrom: updates.onLeaveFrom ?? null }
        : {}),
      ...(updates.onLeaveTo !== undefined ? { onLeaveTo: updates.onLeaveTo ?? null } : {}),
      ...(updates.notificationPreferences !== undefined
        ? { notificationPreferences: updates.notificationPreferences }
        : {}),
    }),
  });
}

export async function saveUsers(users: User[]): Promise<User[]> {
  return users;
}

export async function resetUsers(): Promise<User[]> {
  return getUsers();
}

/** Deactivate + optional lead reassign via API. */
export async function commitUserGraph(next: {
  users: User[];
  leads: Lead[];
  followUps: FollowUp[];
  deactivatedUserId?: string;
  reassignToUserId?: string;
}): Promise<void> {
  if (next.deactivatedUserId) {
    if (next.reassignToUserId) {
      const owned = next.leads
        .filter((l) => l.ownerId === next.deactivatedUserId)
        .map((l) => l.id);
      if (owned.length) {
        await bulkChangeLeadOwner(
          owned,
          next.reassignToUserId,
          'User deactivated — leads reassigned',
          true
        );
      }
    }
    await updateUser(next.deactivatedUserId, { active: false });
  }
}
