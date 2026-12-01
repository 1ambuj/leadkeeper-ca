import { EmailOutboxRecord } from '@shared/types';
import { apiFetch } from './apiClient';

export async function getOutbox(): Promise<EmailOutboxRecord[]> {
  try {
    return await apiFetch<EmailOutboxRecord[]>('/api/email-outbox');
  } catch {
    return [];
  }
}

export async function send(
  to: string,
  subject: string,
  body: string,
  relatedType: string,
  relatedId: string,
  userId = ''
): Promise<EmailOutboxRecord> {
  return apiFetch<EmailOutboxRecord>('/api/email-outbox', {
    method: 'POST',
    body: JSON.stringify({
      to,
      subject,
      body,
      relatedType,
      relatedId,
      ...(userId ? { userId } : {}),
    }),
  });
}

export async function resetOutbox(): Promise<EmailOutboxRecord[]> {
  return getOutbox();
}
