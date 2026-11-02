import { ActivityLog } from '@shared/types';
import { INITIAL_ACTIVITY_LOGS } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '@shared/utils/dateUtils';

// This constant is the key name used to store and retrieve activity logs from storage (like localStorage, IndexedDB, etc).
const ACTIVITY_LOGS_STORAGE_KEY = 'ssa_activity_logs_v2';

/**
 * Fetches all activity logs asynchronously.
 * This function is marked as 'async', so it returns a Promise that will eventually resolve
 * to an array of ActivityLog objects.
 * - getItemAsync is an asynchronous function that retrieves the data from storage
 *   (using the storage key above). If no data is found, it returns INITIAL_ACTIVITY_LOGS as a default.
 */
export async function getActivityLogs(): Promise<ActivityLog[]> {
  // Await means the function pauses here until getItemAsync() returns the result.
  // The returned value will be an array of ActivityLog objects.
  return getItemAsync<ActivityLog[]>(ACTIVITY_LOGS_STORAGE_KEY, INITIAL_ACTIVITY_LOGS);
}

/**
 * Fetches all activity logs for a specific lead, identified by leadId.
 * This is an async function, so it also returns a Promise.
 * 
 * Steps:
 * 1. Gets all activity logs using getActivityLogs() above (await, because it is async).
 * 2. Filters the logs, keeping only those where the leadId matches the input.
 * 3. Sorts the filtered logs in descending order by timestamp (most recent first).
 * 4. Returns the filtered and sorted list.
 */
export async function getActivityLogsByLeadId(leadId: string): Promise<ActivityLog[]> {
  // Wait for all logs to be loaded from storage.
  const logs = await getActivityLogs();

  // Filter logs for the given leadId and sort them by timestamp (latest first).
  return logs
    .filter((l) => l.leadId === leadId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

/**
 * Rule GR-04: Every change is written to an immutable audit log.
 */
export async function createActivityLog(
  data: Omit<ActivityLog, 'id' | 'timestamp'> & { id?: string }
): Promise<ActivityLog> {
  const logs = await getActivityLogs();
  const nowIso = toUTCISOString();

  const newLog: ActivityLog = {
    ...data,
    id: data.id || crypto.randomUUID(),
    timestamp: nowIso,
  };

  const updated = [newLog, ...logs];
  await setItemAsync<ActivityLog[]>(ACTIVITY_LOGS_STORAGE_KEY, updated);
  return newLog;
}

export async function createActivityLogsBatch(
  newLogs: (Omit<ActivityLog, 'id' | 'timestamp'> & { id?: string })[]
): Promise<ActivityLog[]> {
  if (newLogs.length === 0) return getActivityLogs();
  const logs = await getActivityLogs();
  const nowIso = toUTCISOString();

  const formatted: ActivityLog[] = newLogs.map((l) => ({
    ...l,
    id: l.id || crypto.randomUUID(),
    timestamp: nowIso,
  }));

  const updated = [...formatted, ...logs];
  await setItemAsync<ActivityLog[]>(ACTIVITY_LOGS_STORAGE_KEY, updated);
  return updated;
}

export async function resetActivityLogs(): Promise<ActivityLog[]> {
  return setItemAsync<ActivityLog[]>(ACTIVITY_LOGS_STORAGE_KEY, INITIAL_ACTIVITY_LOGS);
}
