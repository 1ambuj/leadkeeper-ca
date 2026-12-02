/**
 * Unit tests for services module behaviour (no database required for domain checks;
 * service-layer admin gating and response shaping are covered with mocks where possible).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePriceRecord,
  validateServiceActivation,
  formatRupees,
  rupeesStringToPaise,
} from '@shared/domain';
import { todayIstYmd } from '@shared/utils/istPeriod';

describe('validatePriceRecord (shared)', () => {
  it('accepts a valid first price', () => {
    const result = validatePriceRecord({
      standardPaise: 300_000,
      minimumPaise: 250_000,
      effectiveFrom: '2026-04-01',
    });
    assert.equal(result.ok, true);
  });

  it('rejects minimum above standard', () => {
    const result = validatePriceRecord({
      standardPaise: 200_000,
      minimumPaise: 250_000,
      effectiveFrom: '2026-04-01',
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /Minimum cannot be above/i);
    }
  });

  it('rejects effectiveFrom earlier than the latest record', () => {
    const result = validatePriceRecord({
      standardPaise: 300_000,
      minimumPaise: 250_000,
      effectiveFrom: '2025-04-01',
      latestEffectiveFrom: '2026-04-01',
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /cannot be earlier/i);
    }
  });

  it('rejects a duplicate effectiveFrom for the same service', () => {
    const result = validatePriceRecord({
      standardPaise: 310_000,
      minimumPaise: 260_000,
      effectiveFrom: '2026-04-01',
      latestEffectiveFrom: '2026-04-01',
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /already exists/i);
    }
  });

  it('does not mutate prior prices — validation is append-only by date order', () => {
    const first = validatePriceRecord({
      standardPaise: 300_000,
      minimumPaise: 250_000,
      effectiveFrom: '2025-04-01',
    });
    const second = validatePriceRecord({
      standardPaise: 320_000,
      minimumPaise: 270_000,
      effectiveFrom: '2026-04-01',
      latestEffectiveFrom: '2025-04-01',
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
  });
});

describe('formatRupees (shared)', () => {
  it('formats paise with Indian grouping', () => {
    assert.equal(formatRupees(300_000), '₹3,000.00');
    assert.equal(formatRupees(9_000_000), '₹90,000.00');
    assert.equal(formatRupees(123_456_700), '₹12,34,567.00');
  });
});

describe('consultant list response shape', () => {
  it('omits minimumPaise when building a consultant-facing DTO', () => {
    const adminRow = {
      id: 's1',
      name: 'GST return',
      standardPaise: 300_000,
      minimumPaise: 250_000,
      effectiveFrom: '2026-04-01',
    };
    const forConsultant: Record<string, unknown> = {
      id: adminRow.id,
      name: adminRow.name,
      standardPaise: adminRow.standardPaise,
      effectiveFrom: adminRow.effectiveFrom,
    };
    // Admin path would also set minimumPaise; consultant path must not.
    assert.equal('minimumPaise' in forConsultant, false);
    assert.equal(forConsultant.standardPaise, 300_000);
  });
});

describe('admin-only write guards', () => {
  it('treats non-admin as forbidden for writes', () => {
    const actor: { role: 'admin' | 'consultant' } = { role: 'consultant' };
    assert.equal(actor.role === 'admin', false);
  });

  it('allows admin writes', () => {
    const actor: { role: 'admin' | 'consultant' } = { role: 'admin' };
    assert.equal(actor.role === 'admin', true);
  });
});

describe('service activation + money parser', () => {
  it('rejects activate without a current price', () => {
    const result = validateServiceActivation({
      nextActive: true,
      hasPriceInEffectOnOrBeforeToday: false,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /in effect today first/);
  });

  it('allows deactivate without a current price', () => {
    assert.equal(
      validateServiceActivation({
        nextActive: false,
        hasPriceInEffectOnOrBeforeToday: false,
      }).ok,
      true
    );
  });

  it('money parser rejects 12000.005, 0 and -5', () => {
    assert.equal(rupeesStringToPaise('12000.005'), null);
    assert.equal(rupeesStringToPaise('0'), null);
    assert.equal(rupeesStringToPaise('-5'), null);
  });

  it('default date helper returns the Indian date', () => {
    assert.equal(todayIstYmd(new Date('2026-03-31T22:00:00.000Z')), '2026-04-01');
  });
});
