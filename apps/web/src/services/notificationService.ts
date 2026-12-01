import { Notification } from '@shared/types';
import { apiFetch, ApiError } from './apiClient';

/**
 * Notifications are stored in Postgres and served by /api/notifications.
 * The signed-in cookie selects the viewer (consultants = own; admins = all).
 */

export async function getNotifications(): Promise<Notification[]> {
  try {
    const data = await apiFetch<{ notifications: Notification[] }>(
      '/api/notifications'
    );
    return data.notifications ?? [];
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return [];
    throw err;
  }
}

export async function getNotificationsByUserId(
  userId: string
): Promise<Notification[]> {
  const notifs = await getNotifications();
  return notifs
    .filter((n) => n.userId === userId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export async function createNotification(
  data: Omit<Notification, 'id' | 'createdAt' | 'read'> & { id?: string }
): Promise<Notification> {
  const res = await apiFetch<{ notification: Notification }>(
    '/api/notifications',
    {
      method: 'POST',
      body: JSON.stringify({
        userId: data.userId,
        type: data.type,
        title: data.title,
        message: data.message,
        leadId: data.leadId || undefined,
        followUpId: data.followUpId || undefined,
      }),
    }
  );
  return res.notification;
}

export async function addNotificationsBatch(
  newNotifs: Notification[]
): Promise<Notification[]> {
  for (const item of newNotifs) {
    try {
      await createNotification(item);
    } catch {
      /* dedupe / validation — skip */
    }
  }
  return getNotifications();
}

export async function markNotificationAsRead(id: string): Promise<Notification> {
  const res = await apiFetch<{ notification: Notification }>(
    `/api/notifications/${id}/read`,
    { method: 'POST' }
  );
  return res.notification;
}

export async function markAllNotificationsAsRead(
  _userId?: string
): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/notifications/read-all', {
    method: 'POST',
  });
}

export async function removeNotificationsByFollowUpId(
  followUpId: string
): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/notifications?followUpId=${encodeURIComponent(followUpId)}`,
    { method: 'DELETE' }
  );
}

export async function removeNotification(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/notifications/${id}`, {
    method: 'DELETE',
  });
}

export async function removeNotificationsByLeadId(leadId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/notifications?leadId=${encodeURIComponent(leadId)}`,
    { method: 'DELETE' }
  );
}

/** Demo reset — clear client state only; DB rows stay for audit. */
export async function resetNotifications(): Promise<Notification[]> {
  return [];
}
