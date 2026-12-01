import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboard,
  forecastPaiseForLead,
  type DashboardComputeInput,
} from './dashboardMetrics';
import { shortRupees } from './pricingRules';
import { endOfIstDayUtc, daysInclusive, validatePeriodRange } from '../utils/istPeriod';

const settings = {
  priorityProbabilities: { Hot: 70, Warm: 40, Cold: 10 },
  staleLimits: { Hot: 3, Warm: 7, Cold: 30 },
  firstResponseLimitHours: 4,
};

function baseInput(
  overrides: Partial<DashboardComputeInput> = {}
): DashboardComputeInput {
  return {
    from: '2026-12-01',
    to: '2026-12-31',
    asOf: '2026-12-15',
    firmWide: true,
    consultantId: null,
    settings,
    leads: [],
    followUps: [],
    consultations: [],
    stageHistory: [],
    targets: [
      {
        id: 't1',
        firmId: 'f1',
        scope: 'firm',
        month: '2026-12-01',
        targetNewLeads: 10,
        targetWonCount: 3,
        targetWonValuePaise: 20_00_000_00,
        createdAt: '',
        updatedAt: '',
      },
    ],
    users: [],
    ...overrides,
  };
}

describe('shortRupees', () => {
  it('formats lakhs and crores', () => {
    assert.equal(shortRupees(4_20_000_00), '₹4.2L');
    assert.equal(shortRupees(1_20_00_000_00), '₹1.2Cr');
  });
});

describe('forecast example (Hot 1L + Warm 50k this month)', () => {
  it('weights to ₹90,000 and excludes next-month Cold', () => {
    const hot = forecastPaiseForLead(1_00_000_00, 'Hot', settings.priorityProbabilities);
    const warm = forecastPaiseForLead(50_000_00, 'Warm', settings.priorityProbabilities);
    assert.equal(hot + warm, 90_000_00);

    const result = computeDashboard(
      baseInput({
        leads: [
          {
            id: 'h1',
            companyName: 'Hot Co',
            source: 'Website',
            priority: 'Hot',
            status: 'Consultation',
            ownerId: 'u1',
            createdAt: '2026-11-01T10:00:00.000Z',
            lastActivityAt: '2026-12-01T10:00:00.000Z',
            estimatedFeePaise: 1_00_000_00,
            expectedCloseDate: '2026-12-20',
          },
          {
            id: 'w1',
            companyName: 'Warm Co',
            source: 'Website',
            priority: 'Warm',
            status: 'Proposal sent',
            ownerId: 'u1',
            createdAt: '2026-11-01T10:00:00.000Z',
            lastActivityAt: '2026-12-01T10:00:00.000Z',
            estimatedFeePaise: 50_000_00,
            expectedCloseDate: '2026-12-10',
          },
          {
            id: 'c1',
            companyName: 'Cold Next',
            source: 'Website',
            priority: 'Cold',
            status: 'New',
            ownerId: 'u1',
            createdAt: '2026-11-01T10:00:00.000Z',
            lastActivityAt: '2026-12-01T10:00:00.000Z',
            estimatedFeePaise: 2_00_000_00,
            expectedCloseDate: '2027-01-05',
          },
        ],
      })
    );
    assert.equal(result.forecast.weightedPaise, 90_000_00);
  });
});

describe('newLeads pace and empty guards', () => {
  it('computes pace and returns null rates when empty', () => {
    const empty = computeDashboard(baseInput({ targets: [] }));
    assert.equal(empty.newLeads.target, null);
    assert.equal(empty.newLeads.pace, null);
    assert.equal(empty.onTimeFollowUps.rate, null);
    assert.equal(empty.onTimeFollowUps.denominator, 0);
    assert.equal(empty.pipelineCoverage, null);

    const withLeads = computeDashboard(
      baseInput({
        asOf: '2026-12-16',
        leads: [
          {
            id: 'n1',
            companyName: 'New',
            source: 'Call',
            priority: 'Hot',
            status: 'New',
            ownerId: 'u1',
            createdAt: '2026-12-05T04:30:00.000Z', // IST 05 Dec
            lastActivityAt: '2026-12-05T04:30:00.000Z',
          },
        ],
      })
    );
    assert.equal(withLeads.newLeads.count, 1);
    // 10 * 16 / 31 ≈ 5.16 → 5
    assert.equal(withLeads.newLeads.pace, Math.floor(10 * 16 / 31 + 0.5));
  });
});

describe('won boundaries', () => {
  it('counts conversion on the last day of the period and flags missing fee', () => {
    const result = computeDashboard(
      baseInput({
        leads: [
          {
            id: 'w-fee',
            companyName: 'Won Fee',
            source: 'Referral',
            referredBy: 'CA X',
            priority: 'Hot',
            status: 'Converted',
            ownerId: 'u2',
            createdAt: '2026-12-01T10:00:00.000Z',
            lastActivityAt: '2026-12-31T12:00:00.000Z',
            estimatedFeePaise: 5_00_000_00,
          },
          {
            id: 'w-nofee',
            companyName: 'Won No Fee',
            source: 'Website',
            priority: 'Warm',
            status: 'Converted',
            ownerId: 'u2',
            createdAt: '2026-12-02T10:00:00.000Z',
            lastActivityAt: '2026-12-31T12:00:00.000Z',
          },
        ],
        stageHistory: [
          {
            leadId: 'w-fee',
            fromStatus: 'Contract pending',
            toStatus: 'Converted',
            // 31 Dec 2026 18:00 IST = 12:30 UTC
            changedAt: '2026-12-31T12:30:00.000Z',
          },
          {
            leadId: 'w-nofee',
            fromStatus: 'Proposal sent',
            toStatus: 'Converted',
            changedAt: '2026-12-20T10:00:00.000Z',
          },
        ],
      })
    );
    assert.equal(result.won.count, 2);
    assert.equal(result.won.valuePaise, 5_00_000_00);
    assert.equal(result.won.missingFeeCount, 1);
  });
});

describe('on-time follow-ups at 23:59 IST', () => {
  it('treats completion at end of due date IST as on time', () => {
    const due = '2026-12-10';
    const completedAt = endOfIstDayUtc(due).toISOString();
    const result = computeDashboard(
      baseInput({
        asOf: '2026-12-15',
        leads: [
          {
            id: 'l1',
            companyName: 'L',
            source: 'Call',
            priority: 'Hot',
            status: 'Consultation',
            ownerId: 'u1',
            createdAt: '2026-12-01T10:00:00.000Z',
            lastActivityAt: '2026-12-10T10:00:00.000Z',
          },
        ],
        followUps: [
          {
            id: 'f1',
            leadId: 'l1',
            dueDate: due,
            status: 'Done',
            assignedToId: 'u1',
            completedAt,
          },
        ],
      })
    );
    assert.equal(result.onTimeFollowUps.numerator, 1);
    assert.equal(result.onTimeFollowUps.denominator, 1);
    assert.equal(result.onTimeFollowUps.rate, 100);
  });
});

describe('first response exactly at the limit', () => {
  it('does not breach when response is exactly 4 hours', () => {
    const created = '2026-12-01T05:00:00.000Z';
    const responded = '2026-12-01T09:00:00.000Z'; // +4h
    const result = computeDashboard(
      baseInput({
        leads: [
          {
            id: 'fr1',
            companyName: 'FR',
            source: 'Walk-in',
            priority: 'Hot',
            status: 'Consultation',
            ownerId: 'u1',
            createdAt: created,
            lastActivityAt: responded,
          },
        ],
        followUps: [
          {
            id: 'f-fr',
            leadId: 'fr1',
            dueDate: '2026-12-01',
            status: 'Done',
            assignedToId: 'u1',
            completedAt: responded,
          },
        ],
      })
    );
    assert.equal(result.firstResponse.breaches, 0);
    assert.equal(result.firstResponse.responded, 1);
    assert.equal(result.firstResponse.medianHours, 4);
  });
});

describe('needsAttention statutory exactly 7 days', () => {
  it('flags deadline on asOf+7 as critical', () => {
    const result = computeDashboard(
      baseInput({
        asOf: '2026-12-01',
        leads: [
          {
            id: 's7',
            companyName: 'Stat',
            source: 'Call',
            priority: 'Hot',
            status: 'New',
            ownerId: 'u1',
            createdAt: '2026-11-20T10:00:00.000Z',
            lastActivityAt: '2026-11-20T10:00:00.000Z',
            estimatedFeePaise: 1_00_000_00,
            statutoryDeadline: '2026-12-08', // exactly 7 days
          },
        ],
        followUps: [
          {
            id: 'fp',
            leadId: 's7',
            dueDate: '2026-12-05',
            status: 'Pending',
            assignedToId: 'u1',
          },
        ],
      })
    );
    assert.ok(
      result.needsAttention.items.some(
        (i) => i.rule === 'statutory_deadline' && i.severity === 'critical'
      )
    );
  });
});

describe('consultant scope discipline', () => {
  it('returns only the scoped consultant discipline row', () => {
    const result = computeDashboard(
      baseInput({
        firmWide: false,
        consultantId: 'u2',
        users: [
          { id: 'u1', name: 'Admin', role: 'admin', active: true },
          { id: 'u2', name: 'Amit', role: 'consultant', active: true },
          { id: 'u3', name: 'Priya', role: 'consultant', active: true },
        ],
        leads: [
          {
            id: 'l2',
            companyName: 'A',
            source: 'Call',
            priority: 'Hot',
            status: 'New',
            ownerId: 'u2',
            createdAt: '2026-12-01T10:00:00.000Z',
            lastActivityAt: '2026-12-01T10:00:00.000Z',
          },
          {
            id: 'l3',
            companyName: 'B',
            source: 'Call',
            priority: 'Hot',
            status: 'New',
            ownerId: 'u3',
            createdAt: '2026-12-01T10:00:00.000Z',
            lastActivityAt: '2026-12-01T10:00:00.000Z',
          },
        ],
      })
    );
    assert.equal(result.discipline.length, 1);
    assert.equal(result.discipline[0].userId, 'u2');
  });
});

describe('period validation', () => {
  it('rejects ranges over 366 days', () => {
    const bad = validatePeriodRange('2025-01-01', '2026-12-31', 366);
    assert.equal(bad.ok, false);
    assert.equal(daysInclusive('2026-12-01', '2026-12-01'), 1);
  });
});

describe('unscheduledPaise', () => {
  it('keeps fee-without-close-date out of forecast', () => {
    const result = computeDashboard(
      baseInput({
        leads: [
          {
            id: 'u',
            companyName: 'Unsched',
            source: 'Call',
            priority: 'Hot',
            status: 'Consultation',
            ownerId: 'u1',
            createdAt: '2026-11-01T10:00:00.000Z',
            lastActivityAt: '2026-12-01T10:00:00.000Z',
            estimatedFeePaise: 80_000_00,
            expectedCloseDate: null,
          },
        ],
      })
    );
    assert.equal(result.forecast.weightedPaise, 0);
    assert.equal(result.forecast.unscheduledPaise, 80_000_00);
  });
});
