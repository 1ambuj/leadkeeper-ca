import { FollowUp, Lead, User } from '@shared/types';
import { INITIAL_USERS } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { SYSTEM_USER } from '@shared/config/appConfig';
import { saveLeads, getAllLeads } from './leadService';
import { saveFollowUps, getFollowUps } from './followUpService';

const USERS_STORAGE_KEY = 'ssa_users_v2';
const CURRENT_USER_KEY = 'ssa_current_user_id_v2';

export async function getUsers(): Promise<User[]> {
  return getItemAsync<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
}

export async function getUserById(id: string): Promise<User | null> {
  if (id === 'system' || id === SYSTEM_USER.id) {
    return SYSTEM_USER;
  }
  const users = await getUsers();
  return users.find((u) => u.id === id) || null;
}

export async function getCurrentUserId(): Promise<string> {
  return getItemAsync<string>(CURRENT_USER_KEY, 'u1'); // Default to Mr. Sharma (Admin)
}

export async function setCurrentUserId(userId: string): Promise<string> {
  return setItemAsync<string>(CURRENT_USER_KEY, userId);
}

export async function createUser(user: User): Promise<User> {
  const users = await getUsers();
  const updated = [...users, user];
  await setItemAsync<User[]>(USERS_STORAGE_KEY, updated);
  return user;
}

export async function updateUser(id: string, updates: Partial<User>): Promise<User> {
  const users = await getUsers();
  const index = users.findIndex((u) => u.id === id);
  if (index === -1) {
    throw new Error(`User ${id} not found`);
  }
  const updatedUser = { ...users[index], ...updates };
  users[index] = updatedUser;
  await setItemAsync<User[]>(USERS_STORAGE_KEY, users);
  return updatedUser;
}

export async function saveUsers(users: User[]): Promise<User[]> {
  return setItemAsync<User[]>(USERS_STORAGE_KEY, users);
}

export async function resetUsers(): Promise<User[]> {
  return setItemAsync<User[]>(USERS_STORAGE_KEY, INITIAL_USERS);
}

/** Writes users, leads, and follow-ups together. Restores the previous copies if a later write fails. */
export async function commitUserGraph(next: {
  users: User[];
  leads: Lead[];
  followUps: FollowUp[];
}): Promise<void> {
  const previousUsers = await getUsers();
  const previousLeads = await getAllLeads();
  const previousFollowUps = await getFollowUps();
  try {
    await saveUsers(next.users);
    await saveLeads(next.leads);
    await saveFollowUps(next.followUps);
  } catch (error) {
    await saveUsers(previousUsers);
    await saveLeads(previousLeads);
    await saveFollowUps(previousFollowUps);
    throw error;
  }
}
