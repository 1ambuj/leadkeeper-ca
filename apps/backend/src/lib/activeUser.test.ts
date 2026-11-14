import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, FieldsValidationError } from './errors';
import {
  FOREIGN_OWNER_MESSAGE,
  ASSIGNEE_INACTIVE_MESSAGE,
  inactiveAssigneeError,
  rejectForeignOwnerIfConsultant,
} from './activeUser';

describe('lead create owner rules', () => {
  it('rejects a consultant sending a foreign ownerId', () => {
    assert.throws(
      () =>
        rejectForeignOwnerIfConsultant(
          'consultant',
          'user-self',
          'user-other'
        ),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 403);
        assert.equal(err.message, FOREIGN_OWNER_MESSAGE);
        return true;
      }
    );
  });

  it('allows a consultant when ownerId is themselves', () => {
    assert.doesNotThrow(() =>
      rejectForeignOwnerIfConsultant('consultant', 'user-self', 'user-self')
    );
  });

  it('allows an admin to request any ownerId (active check is separate)', () => {
    assert.doesNotThrow(() =>
      rejectForeignOwnerIfConsultant('admin', 'admin-1', 'consultant-9')
    );
  });
});

describe('assignee active-user field error', () => {
  it('rejects inactive assignee with fields.<name>', () => {
    const err = inactiveAssigneeError('assignedToId');
    assert.ok(err instanceof FieldsValidationError);
    assert.equal(err.statusCode, 400);
    assert.equal(err.fields.assignedToId, ASSIGNEE_INACTIVE_MESSAGE);

    const reassign = inactiveAssigneeError('newAssigneeId');
    assert.equal(reassign.fields.newAssigneeId, ASSIGNEE_INACTIVE_MESSAGE);

    const next = inactiveAssigneeError('nextFollowUpAssigneeId');
    assert.equal(next.fields.nextFollowUpAssigneeId, ASSIGNEE_INACTIVE_MESSAGE);
  });
});
