import { ActivityLog } from '@shared/types';
import { apiFetch } from './apiClient';

export async function getActivityLogs(): Promise<ActivityLog[]> {
  return apiFetch<ActivityLog[]>('/api/activity-logs');
}

export async function getActivityLogsByLeadId(leadId: string): Promise<ActivityLog[]> {
  return apiFetch<ActivityLog[]>(
    `/api/activity-logs?leadId=${encodeURIComponent(leadId)}`
  );
}

export async function createActivityLog(
  data: Omit<ActivityLog, 'id' | 'timestamp'> & { id?: string }
): Promise<ActivityLog> {
  return apiFetch<ActivityLog>('/api/activity-logs', {
    method: 'POST',
    body: JSON.stringify({
      leadId: data.leadId,
      action: data.action,
      details: data.details,
      oldValue: data.oldValue,
      newValue: data.newValue,
    }),
  });
}

export async function createActivityLogsBatch(
  newLogs: (Omit<ActivityLog, 'id' | 'timestamp'> & { id?: string })[]
): Promise<ActivityLog[]> {
  if (newLogs.length === 0) return getActivityLogs();
  return apiFetch<ActivityLog[]>('/api/activity-logs/batch', {
    method: 'POST',
    body: JSON.stringify({
      logs: newLogs.map((l) => ({
        leadId: l.leadId,
        action: l.action,
        details: l.details,
        oldValue: l.oldValue,
        newValue: l.newValue,
      })),
    }),
  });
}

export async function resetActivityLogs(): Promise<ActivityLog[]> {
  return getActivityLogs();
}
