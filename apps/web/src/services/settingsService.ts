import { AppSettings } from '@shared/types';
import { DEFAULT_APP_SETTINGS } from '@shared/config/appConfig';
import { apiFetch } from './apiClient';

export async function getSettings(): Promise<AppSettings> {
  try {
    return await apiFetch<AppSettings>('/api/settings');
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function updateSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
  return apiFetch<AppSettings>('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function resetSettings(): Promise<AppSettings> {
  return getSettings();
}
