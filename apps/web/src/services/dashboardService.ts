import type { DashboardResponse } from '@shared/types';
import { apiFetch } from './apiClient';

export type DashboardQuery = {
  from: string;
  to: string;
  consultantId?: string | null;
  asOf?: string | null;
  signal?: AbortSignal;
};

export async function fetchDashboard(query: DashboardQuery): Promise<DashboardResponse> {
  const params = new URLSearchParams();
  params.set('from', query.from);
  params.set('to', query.to);
  if (query.consultantId) params.set('consultantId', query.consultantId);
  if (query.asOf) params.set('asOf', query.asOf);
  return apiFetch<DashboardResponse>(`/api/dashboard?${params.toString()}`, {
    signal: query.signal,
  });
}
