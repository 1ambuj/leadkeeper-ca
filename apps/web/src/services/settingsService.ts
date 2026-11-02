import { AppSettings } from '@shared/types';
import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';
import { getItemAsync, setItemAsync } from './storageHelper';

const SETTINGS_STORAGE_KEY = 'ssa_app_settings_v1';

export async function getSettings(): Promise<AppSettings> {
  return getItemAsync<AppSettings>(SETTINGS_STORAGE_KEY, DEFAULT_APP_SETTINGS);
}

export async function updateSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const updated: AppSettings = {
    ...current,
    ...updates,
    staleLimits: {
      ...current.staleLimits,
      ...(updates.staleLimits || {}),
    },
    escalationDays: {
      ...current.escalationDays,
      ...(updates.escalationDays || {}),
    },
    reminderTimes: {
      ...current.reminderTimes,
      ...(updates.reminderTimes || {}),
    },
    priorityProbabilities: {
      ...current.priorityProbabilities,
      ...(updates.priorityProbabilities || {}),
    },
    visibility: {
      ...current.visibility,
      ...(updates.visibility || {}),
    },
  };

  await setItemAsync<AppSettings>(SETTINGS_STORAGE_KEY, updated);
  return updated;
}

export async function resetSettings(): Promise<AppSettings> {
  return setItemAsync<AppSettings>(SETTINGS_STORAGE_KEY, DEFAULT_APP_SETTINGS);
}
