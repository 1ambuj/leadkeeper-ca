import type { Service, ServiceBillingType, ServiceFamily, ServicePrice } from '@shared/types';
import { apiFetch } from './apiClient';

export type ServiceListItem = Service & {
  standardPaise: number | null;
  effectiveFrom: string | null;
  /** Admin only — omitted for consultants. */
  minimumPaise?: number | null;
};

export type CreateServicePayload = {
  name: string;
  family: ServiceFamily;
  billingType: ServiceBillingType;
  unit: string;
  gstRatePercent: number;
  requiresAcceptanceCheck?: boolean;
  initialPrice: {
    standardPaise: number;
    minimumPaise: number;
    effectiveFrom: string;
  };
};

export type PatchServicePayload = Partial<
  Omit<CreateServicePayload, 'initialPrice'>
> & {
  active?: boolean;
};

export type AddPricePayload = {
  standardPaise: number;
  minimumPaise: number;
  effectiveFrom: string;
};

export async function listServices(): Promise<ServiceListItem[]> {
  const data = await apiFetch<{ services: ServiceListItem[] }>('/api/services');
  return data.services ?? [];
}

export async function createService(payload: CreateServicePayload): Promise<Service> {
  const data = await apiFetch<{ service: Service }>('/api/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.service;
}

export async function patchService(
  id: string,
  payload: PatchServicePayload
): Promise<Service> {
  const data = await apiFetch<{ service: Service }>(`/api/services/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.service;
}

export async function listServicePrices(serviceId: string): Promise<ServicePrice[]> {
  const data = await apiFetch<{ prices: ServicePrice[] }>(
    `/api/services/${serviceId}/prices`
  );
  return data.prices ?? [];
}

export async function addServicePrice(
  serviceId: string,
  payload: AddPricePayload
): Promise<ServicePrice> {
  const data = await apiFetch<{ price: ServicePrice }>(
    `/api/services/${serviceId}/prices`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.price;
}
