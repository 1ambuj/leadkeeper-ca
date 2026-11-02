import { Notification } from '@shared/types';
import { INITIAL_NOTIFICATIONS } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '@shared/utils/dateUtils';

const NOTIFICATIONS_STORAGE_KEY = 'ssa_notifications_v2';

export async function getNotifications(): Promise<Notification[]> {
  return getItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, INITIAL_NOTIFICATIONS);
}

export async function getNotificationsByUserId(userId: string): Promise<Notification[]> {
  const notifs = await getNotifications();
  return notifs
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function createNotification(
  data: Omit<Notification, 'id' | 'createdAt' | 'read'> & { id?: string }
): Promise<Notification> {
  const notifs = await getNotifications();
  const nowIso = toUTCISOString();

  const newNotif: Notification = {
    ...data,
    id: data.id || crypto.randomUUID(),
    createdAt: nowIso,
    read: false,
  };

  const updated = [newNotif, ...notifs];
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, updated);
  return newNotif;
}

export async function addNotificationsBatch(newNotifs: Notification[]): Promise<Notification[]> {
  if (newNotifs.length === 0) return getNotifications();
  const notifs = await getNotifications();
  const existingIds = new Set(notifs.map((n) => n.id));
  const toAdd = newNotifs.filter((n) => !existingIds.has(n.id));

  const updated = [...toAdd, ...notifs];
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, updated);
  return updated;
}

export async function markNotificationAsRead(id: string): Promise<Notification> {
  const notifs = await getNotifications();
  const index = notifs.findIndex((n) => n.id === id);
  if (index === -1) {
    throw new Error(`Notification with ID ${id} not found.`);
  }

  notifs[index] = { ...notifs[index], read: true };
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, notifs);
  return notifs[index];
}

export async function markAllNotificationsAsRead(userId?: string): Promise<void> {
  const notifs = await getNotifications();
  const updated = notifs.map((n) => {
    if (!userId || n.userId === userId) {
      return { ...n, read: true };
    }
    return n;
  });
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, updated);
}

/**
 * Rule GR-08: Reminders stop immediately once a follow-up is completed or cancelled.
 */
export async function removeNotificationsByFollowUpId(followUpId: string): Promise<void> {
  const notifs = await getNotifications();
  const updated = notifs.filter((n) => n.followUpId !== followUpId);
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, updated);
}

export async function removeNotification(id: string): Promise<void> {
  const notifs = await getNotifications();
  const updated = notifs.filter((n) => n.id !== id);
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, updated);
}

export async function removeNotificationsByLeadId(leadId: string): Promise<void> {
  const notifs = await getNotifications();
  const updated = notifs.filter((n) => n.leadId !== leadId);
  await setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, updated);
}

export async function resetNotifications(): Promise<Notification[]> {
  return setItemAsync<Notification[]>(NOTIFICATIONS_STORAGE_KEY, INITIAL_NOTIFICATIONS);
}
