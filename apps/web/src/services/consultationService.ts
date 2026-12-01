import { Consultation } from '@shared/types';
import { apiFetch } from './apiClient';

export async function getConsultations(): Promise<Consultation[]> {
  return [];
}

export async function getConsultationsByLeadId(leadId: string): Promise<Consultation[]> {
  return apiFetch<Consultation[]>(`/api/leads/${leadId}/consultations`);
}

export async function createConsultation(
  data: Omit<Consultation, 'id' | 'createdAt'> & {
    id?: string;
    nextFollowUpDate: string;
    nextFollowUpPurpose: string;
    nextFollowUpType?: 'Call' | 'Meeting';
    snoozeReason?: string;
  }
): Promise<Consultation> {
  return apiFetch<Consultation>(`/api/leads/${data.leadId}/consultations`, {
    method: 'POST',
    body: JSON.stringify({
      dateTime: data.dateTime,
      mode: data.mode,
      attendees: data.attendees,
      requirementsCaptured: data.requirementsCaptured,
      documentsReceived: data.documentsReceived,
      notes: data.notes,
      nextFollowUpDate: data.nextFollowUpDate,
      nextFollowUpPurpose: data.nextFollowUpPurpose,
      nextFollowUpType: data.nextFollowUpType ?? null,
      snoozeReason: data.snoozeReason ?? null,
    }),
  });
}

export async function resetConsultations(): Promise<Consultation[]> {
  return [];
}
