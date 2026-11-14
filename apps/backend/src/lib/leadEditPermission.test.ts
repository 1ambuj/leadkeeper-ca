import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EDIT_DENIED_MESSAGE, evaluateCanEditLead } from './leadEditPermission';
import {
  assertNoForbiddenFollowUpPatchFields,
  assertNoProtectedLeadPatchFields,
  createLeadBodySchema,
  parseStrictBody,
  patchFollowUpBodySchema,
  patchLeadBodySchema,
} from './requestSchemas';
import { FieldsValidationError } from './errors';

describe('evaluateCanEditLead (permission)', () => {
  it('allows admin on any lead', () => {
    const result = evaluateCanEditLead({
      role: 'admin',
      userId: 'admin-1',
      ownerId: 'owner-1',
      pendingAssigneeIds: [],
    });
    assert.equal(result.allowed, true);
  });

  it('allows the lead owner', () => {
    const result = evaluateCanEditLead({
      role: 'consultant',
      userId: 'owner-1',
      ownerId: 'owner-1',
      pendingAssigneeIds: [],
    });
    assert.equal(result.allowed, true);
  });

  it('allows a consultant with a pending follow-up assignment', () => {
    const result = evaluateCanEditLead({
      role: 'consultant',
      userId: 'assignee-1',
      ownerId: 'owner-1',
      pendingAssigneeIds: ['assignee-1'],
    });
    assert.equal(result.allowed, true);
  });

  it('denies another consultant with the shared message', () => {
    const result = evaluateCanEditLead({
      role: 'consultant',
      userId: 'stranger-1',
      ownerId: 'owner-1',
      pendingAssigneeIds: ['assignee-1'],
    });
    assert.equal(result.allowed, false);
    if (!result.allowed) {
      assert.equal(result.error, EDIT_DENIED_MESSAGE);
    }
  });
});

describe('field whitelist (zod + protected fields)', () => {
  it('rejects protected lead PATCH fields with 400 fields map', () => {
    assert.throws(
      () => assertNoProtectedLeadPatchFields({ ownerId: 'x', companyName: 'Acme' }),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.equal(err.statusCode, 400);
        assert.ok(err.fields.ownerId);
        return true;
      }
    );
  });

  it('rejects unknown lead PATCH fields', () => {
    assert.throws(
      () => parseStrictBody(patchLeadBodySchema, { companyName: 'Acme', hackerField: 1 }),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.ok(err.fields.hackerField);
        return true;
      }
    );
  });

  it('accepts a valid lead create payload', () => {
    const parsed = parseStrictBody(createLeadBodySchema, {
      companyName: 'Acme',
      contactPerson: 'Ravi',
      mobile: '9876543210',
      email: 'ravi@acme.test',
      city: 'Mumbai',
      source: 'Manual',
      services: ['GST'],
      priority: 'Warm',
      ownerId: '00000000-0000-4000-8000-000000000002',
    });
    assert.equal(parsed.companyName, 'Acme');
  });

  it('rejects forbidden follow-up PATCH status/outcome', () => {
    assert.throws(
      () => assertNoForbiddenFollowUpPatchFields({ status: 'Done', dueDate: '2026-10-20' }),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.ok(err.fields.status);
        return true;
      }
    );
  });

  it('accepts a valid follow-up PATCH payload', () => {
    const parsed = parseStrictBody(patchFollowUpBodySchema, {
      dueDate: '2026-10-20',
      purpose: 'Call again',
    });
    assert.equal(parsed.dueDate, '2026-10-20');
  });
});
