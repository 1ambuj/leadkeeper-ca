import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkQuotedPrice,
  computeLine,
  computeProposalTotals,
  formatRupees,
  getEffectivePrice,
  rupeesStringToPaise,
  validateBelowMinimumReason,
  validatePriceRecord,
  validateServiceActivation,
} from './pricingRules';
import { todayIstYmd } from '../utils/istPeriod';

describe('getEffectivePrice', () => {
  const prices = [
    {
      serviceId: 'svc-1',
      standardPaise: 300_000,
      minimumPaise: 250_000,
      effectiveFrom: '2025-01-01',
    },
    {
      serviceId: 'svc-1',
      standardPaise: 320_000,
      minimumPaise: 260_000,
      effectiveFrom: '2026-04-01',
    },
    {
      serviceId: 'svc-2',
      standardPaise: 100_000,
      minimumPaise: 80_000,
      effectiveFrom: '2026-01-01',
    },
  ];

  it('picks the latest price on or before the date', () => {
    const jan = getEffectivePrice(prices, 'svc-1', '2026-01-15');
    assert.equal(jan?.standardPaise, 300_000);
    assert.equal(jan?.effectiveFrom, '2025-01-01');

    const apr = getEffectivePrice(prices, 'svc-1', '2026-04-01');
    assert.equal(apr?.standardPaise, 320_000);
    assert.equal(apr?.effectiveFrom, '2026-04-01');
  });

  it('returns null when no price is in effect yet', () => {
    assert.equal(getEffectivePrice(prices, 'svc-1', '2024-12-31'), null);
  });
});

describe('checkQuotedPrice', () => {
  const price = { standardPaise: 300_000, minimumPaise: 250_000 };

  it('marks the worked example quote as below_standard', () => {
    // ₹3,000 standard, ₹2,700 quoted, ₹2,500 minimum
    const result = checkQuotedPrice(270_000, price);
    assert.equal(result.status, 'below_standard');
    assert.equal(result.shortfallPaise, 30_000);
  });

  it('treats equal to minimum as ok (not below_minimum)', () => {
    const result = checkQuotedPrice(250_000, price);
    assert.equal(result.status, 'below_standard');
    assert.equal(result.shortfallPaise, 50_000);
  });

  it('marks one paisa below minimum as below_minimum', () => {
    const result = checkQuotedPrice(249_999, price);
    assert.equal(result.status, 'below_minimum');
    assert.equal(result.shortfallPaise, 1);
  });

  it('returns ok at or above standard', () => {
    assert.equal(checkQuotedPrice(300_000, price).status, 'ok');
    assert.equal(checkQuotedPrice(310_000, price).status, 'ok');
  });
});

describe('validateBelowMinimumReason', () => {
  it('rejects a short comment', () => {
    const result = validateBelowMinimumReason('client_budget', 'too short');
    assert.equal(result.ok, false);
  });

  it('accepts a valid code and long enough comment', () => {
    const result = validateBelowMinimumReason(
      'client_budget',
      'Client budget capped after negotiation with CFO.'
    );
    assert.equal(result.ok, true);
  });
});

describe('computeLine / computeProposalTotals (worked example)', () => {
  it('computes 12 × ₹2,700 @ 18% GST', () => {
    // standard ₹3,000/mo, quoted ₹2,700/mo, min ₹2,500, qty 12, GST 18%
    const quotedPaise = 270_000;
    const line = computeLine(12, quotedPaise, 18);
    assert.equal(line.lineSubtotalPaise, 3_240_000); // ₹32,400
    assert.equal(line.lineGstPaise, 583_200); // ₹5,832
    assert.equal(line.lineTotalPaise, 3_823_200); // ₹38,232

    const quoteCheck = checkQuotedPrice(quotedPaise, {
      standardPaise: 300_000,
      minimumPaise: 250_000,
    });
    assert.equal(quoteCheck.status, 'below_standard');

    const totals = computeProposalTotals([line]);
    assert.equal(totals.subtotalPaise, 3_240_000);
    assert.equal(totals.gstPaise, 583_200);
    assert.equal(totals.totalPaise, 3_823_200);

    assert.equal(formatRupees(totals.subtotalPaise), '₹32,400.00');
    assert.equal(formatRupees(totals.gstPaise), '₹5,832.00');
    assert.equal(formatRupees(totals.totalPaise), '₹38,232.00');
  });
});

describe('validatePriceRecord', () => {
  it('rejects minimum above standard and earlier effective dates', () => {
    assert.equal(
      validatePriceRecord({
        standardPaise: 100,
        minimumPaise: 200,
        effectiveFrom: '2026-01-01',
      }).ok,
      false
    );
    assert.equal(
      validatePriceRecord({
        standardPaise: 300_000,
        minimumPaise: 250_000,
        effectiveFrom: '2025-01-01',
        latestEffectiveFrom: '2026-01-01',
      }).ok,
      false
    );
    assert.equal(
      validatePriceRecord({
        standardPaise: 300_000,
        minimumPaise: 250_000,
        effectiveFrom: '2026-06-01',
        latestEffectiveFrom: '2026-01-01',
      }).ok,
      true
    );
  });
});

describe('rupeesStringToPaise', () => {
  it('rejects more than two decimals, zero, and negative amounts', () => {
    assert.equal(rupeesStringToPaise('12000.005'), null);
    assert.equal(rupeesStringToPaise('0'), null);
    assert.equal(rupeesStringToPaise('-5'), null);
  });

  it('accepts valid positive amounts', () => {
    assert.equal(rupeesStringToPaise('0.30'), 30);
    assert.equal(rupeesStringToPaise('5000.00'), 500_000);
  });
});

describe('validateServiceActivation', () => {
  it('allows deactivating always', () => {
    assert.equal(
      validateServiceActivation({
        nextActive: false,
        hasPriceInEffectOnOrBeforeToday: false,
      }).ok,
      true
    );
  });

  it('rejects activating without a current price', () => {
    const result = validateServiceActivation({
      nextActive: true,
      hasPriceInEffectOnOrBeforeToday: false,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /Add a price that is in effect today first/);
    }
  });

  it('allows activating when a price is in effect today', () => {
    assert.equal(
      validateServiceActivation({
        nextActive: true,
        hasPriceInEffectOnOrBeforeToday: true,
      }).ok,
      true
    );
  });
});

describe('todayIstYmd', () => {
  it('returns the Indian calendar date for a known instant', () => {
    // 2026-03-31 22:00 UTC = 2026-04-01 03:30 IST
    assert.equal(todayIstYmd(new Date('2026-03-31T22:00:00.000Z')), '2026-04-01');
  });
});
