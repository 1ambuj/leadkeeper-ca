import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertLeadPipelineFields, createLeadBodySchema } from './requestSchemas';
import { FieldsValidationError } from './errors';
import { rupeesStringToPaise } from '@shared/domain';

describe('assertLeadPipelineFields', () => {
  it('rejects negative estimated fee', () => {
    assert.throws(
      () =>
        assertLeadPipelineFields({
          estimatedFeePaise: -1,
          isCreate: true,
          today: '2026-12-01',
        }),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.match(err.fields.estimatedFeePaise ?? '', /paise/i);
        return true;
      }
    );
  });

  it('rejects non-integer fee', () => {
    assert.throws(
      () => assertLeadPipelineFields({ estimatedFeePaise: 12.5 }),
      FieldsValidationError
    );
  });

  it('rejects expected close before created date', () => {
    assert.throws(
      () =>
        assertLeadPipelineFields({
          expectedCloseDate: '2026-11-01',
          createdDate: '2026-12-01',
        }),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.match(err.fields.expectedCloseDate ?? '', /before/i);
        return true;
      }
    );
  });

  it('rejects past statutory deadline on create', () => {
    assert.throws(
      () =>
        assertLeadPipelineFields({
          statutoryDeadline: '2026-11-30',
          today: '2026-12-01',
          isCreate: true,
        }),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.match(err.fields.statutoryDeadline ?? '', /past/i);
        return true;
      }
    );
  });

  it('allows past statutory deadline on patch (not create)', () => {
    assert.doesNotThrow(() =>
      assertLeadPipelineFields({
        statutoryDeadline: '2026-11-30',
        today: '2026-12-01',
        isCreate: false,
      })
    );
  });
});

describe('createLeadBodySchema fee validation', () => {
  const base = {
    companyName: 'Acme',
    contactPerson: 'A',
    mobile: '9876543210',
    city: 'Mumbai',
    source: 'Website' as const,
    services: ['GST Return & Audit'],
    priority: 'Hot' as const,
    ownerId: '00000000-0000-4000-8000-000000000002',
  };

  it('rejects negative estimatedFeePaise in zod schema', () => {
    const result = createLeadBodySchema.safeParse({
      ...base,
      estimatedFeePaise: -100,
    });
    assert.equal(result.success, false);
  });

  it('accepts zero fee and future statutory deadline', () => {
    const result = createLeadBodySchema.safeParse({
      ...base,
      estimatedFeePaise: 0,
      expectedCloseDate: '2026-12-15',
      statutoryDeadline: '2026-12-10',
    });
    assert.equal(result.success, true);
  });
});

describe('rupeesStringToPaise edge cases', () => {
  it('converts 1234.56 without float error', () => {
    assert.equal(rupeesStringToPaise('1234.56'), 123456);
  });

  it('converts 0.30', () => {
    assert.equal(rupeesStringToPaise('0.30'), 30);
  });

  it('converts 100', () => {
    assert.equal(rupeesStringToPaise('100'), 10000);
  });

  it('rejects invalid strings', () => {
    assert.equal(rupeesStringToPaise('12.345'), null);
    assert.equal(rupeesStringToPaise('12000.005'), null);
    assert.equal(rupeesStringToPaise('0'), null);
    assert.equal(rupeesStringToPaise('-5'), null);
    assert.equal(rupeesStringToPaise('-1'), null);
    assert.equal(rupeesStringToPaise('abc'), null);
  });
});
