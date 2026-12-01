import { FollowUp, Lead, Note, User } from '@shared/types';
import { canEditLead } from '@shared/domain';
import { apiFetch } from './apiClient';

export async function getNotes(): Promise<Note[]> {
  return apiFetch<Note[]>('/api/notes');
}

export async function getNotesByLeadId(leadId: string): Promise<Note[]> {
  return apiFetch<Note[]>(`/api/notes?leadId=${encodeURIComponent(leadId)}`);
}

export async function createNote(
  data: Omit<Note, 'id' | 'createdAt'> & { id?: string },
  actor: User,
  lead: Lead,
  followUps: FollowUp[]
): Promise<Note> {
  const permission = canEditLead(actor, lead, followUps);
  if (!permission.allowed) {
    throw new Error(permission.error);
  }
  return apiFetch<Note>('/api/notes', {
    method: 'POST',
    body: JSON.stringify({
      leadId: data.leadId,
      content: data.content,
    }),
  });
}

export async function resetNotes(): Promise<Note[]> {
  return getNotes();
}
