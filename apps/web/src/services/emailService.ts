import { EmailOutboxRecord } from '@shared/types';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '@shared/utils/dateUtils';

const EMAIL_OUTBOX_KEY = 'ssa_email_outbox_v1';

export async function getOutbox(): Promise<EmailOutboxRecord[]> {
  return getItemAsync<EmailOutboxRecord[]>(EMAIL_OUTBOX_KEY, []);
}

/**
 * Writes one outbox row. A real provider can replace the body of this function later.
 * Callers stay the same: send(to, subject, body, relatedType, relatedId).
 */
export async function send(
  to: string,
  subject: string,
  body: string,
  relatedType: string,
  relatedId: string,
  userId = ''
): Promise<EmailOutboxRecord> {
  const record: EmailOutboxRecord = {
    id: crypto.randomUUID(),
    to,
    subject,
    body,
    relatedType,
    relatedId,
    status: 'Queued',
    createdAt: toUTCISOString(),
    userId,
  };
  const existing = await getOutbox();
  await setItemAsync(EMAIL_OUTBOX_KEY, [record, ...existing]);
  return record;
}

export async function resetOutbox(): Promise<EmailOutboxRecord[]> {
  await setItemAsync<EmailOutboxRecord[]>(EMAIL_OUTBOX_KEY, []);
  return [];
}
