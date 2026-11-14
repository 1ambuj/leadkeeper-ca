import { pool } from '../db/pool';
import { AppError, FieldsValidationError } from './errors';

const ASSIGNEE_INACTIVE_MESSAGE = 'User not found or inactive';
const FOREIGN_OWNER_MESSAGE = 'Only an admin can assign a lead to another user';

/**
 * Ensure `userId` exists and is active.
 * On failure: 400 with fields.<fieldName> = "User not found or inactive".
 */
export async function assertActiveUserId(
  userId: string,
  fieldName: string
): Promise<void> {
  const result = await pool.query(
    `SELECT id FROM users WHERE id = $1 AND active = TRUE LIMIT 1`,
    [userId]
  );
  if (!result.rows[0]) {
    throw new FieldsValidationError('Invalid user reference.', {
      [fieldName]: ASSIGNEE_INACTIVE_MESSAGE,
    });
  }
}

/**
 * POST /api/leads owner rules:
 * - consultant → always self; foreign ownerId → 403
 * - admin → ownerId must be an existing active user
 */
export async function resolveLeadCreateOwnerId(
  actor: { id: string; role: 'admin' | 'consultant' },
  requestedOwnerId: string
): Promise<string> {
  if (actor.role === 'consultant') {
    if (requestedOwnerId !== actor.id) {
      throw new AppError(FOREIGN_OWNER_MESSAGE, 403);
    }
    return actor.id;
  }
  await assertActiveUserId(requestedOwnerId, 'ownerId');
  return requestedOwnerId;
}

/** Pure consultant rule for unit tests (no DB). */
export function rejectForeignOwnerIfConsultant(
  role: 'admin' | 'consultant',
  actorId: string,
  requestedOwnerId: string
): void {
  if (role === 'consultant' && requestedOwnerId !== actorId) {
    throw new AppError(FOREIGN_OWNER_MESSAGE, 403);
  }
}

/** Build the standard inactive-assignee field error (unit-tested shape). */
export function inactiveAssigneeError(fieldName: string): FieldsValidationError {
  return new FieldsValidationError('Invalid user reference.', {
    [fieldName]: ASSIGNEE_INACTIVE_MESSAGE,
  });
}

export { ASSIGNEE_INACTIVE_MESSAGE, FOREIGN_OWNER_MESSAGE };
