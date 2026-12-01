import type { Target, TargetScope } from '@shared/types';
import { apiFetch } from './apiClient';

export async function listTargets(month: string): Promise<Target[]> {
  const q = encodeURIComponent(month.length === 7 ? month : month.slice(0, 7));
  const data = await apiFetch<{ targets: Target[] }>(`/api/targets?month=${q}`);
  return data.targets ?? [];
}

export async function upsertTarget(input: {
  scope: TargetScope;
  userId?: string | null;
  month: string;
  targetNewLeads: number;
  targetWonCount: number;
  targetWonValuePaise: number;
}): Promise<Target> {
  const data = await apiFetch<{ target: Target }>('/api/targets', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return data.target;
}
