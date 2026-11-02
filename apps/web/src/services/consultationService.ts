import { Consultation } from '@shared/types';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '@shared/utils/dateUtils';

const CONSULTATIONS_STORAGE_KEY = 'ssa_consultations_v2';

export async function getConsultations(): Promise<Consultation[]> {
  return getItemAsync<Consultation[]>(CONSULTATIONS_STORAGE_KEY, []);
}

export async function getConsultationsByLeadId(leadId: string): Promise<Consultation[]> {
  const consultations = await getConsultations();
  return consultations
    .filter((c) => c.leadId === leadId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Rule F05: Record client consultation.
 */
export async function createConsultation(
  data: Omit<Consultation, 'id' | 'createdAt'> & { id?: string }
): Promise<Consultation> {
  const consultations = await getConsultations();
  const nowIso = toUTCISOString();

  const newConsultation: Consultation = {
    ...data,
    id: data.id || crypto.randomUUID(),
    createdAt: nowIso,
  };

  const updated = [newConsultation, ...consultations];
  await setItemAsync<Consultation[]>(CONSULTATIONS_STORAGE_KEY, updated);
  return newConsultation;
}

export async function resetConsultations(): Promise<Consultation[]> {
  return setItemAsync<Consultation[]>(CONSULTATIONS_STORAGE_KEY, []);
}
