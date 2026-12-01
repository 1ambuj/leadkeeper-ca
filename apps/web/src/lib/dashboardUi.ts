/**
 * Presentation helpers for the dashboard screen (no business metric rules).
 */

import {
  addCalendarDays,
  istMonthStart,
  istYmdFromInstant,
} from '@shared/utils/istPeriod';

export type PeriodPreset = 'this_month' | 'last_month' | 'this_quarter' | 'custom';

export type TileState =
  | { kind: 'loading' }
  | { kind: 'no_target' }
  | { kind: 'no_data' }
  | { kind: 'value'; valueLabel: string; targetLabel?: string; progress?: number | null; varianceLabel?: string; tone: 'good' | 'warn' | 'bad' | 'neutral' };

export function resolvePeriod(
  preset: PeriodPreset,
  asOfYmd: string,
  custom?: { from: string; to: string }
): { from: string; to: string } {
  if (preset === 'custom' && custom) return custom;
  const monthStart = istMonthStart(asOfYmd);
  if (preset === 'this_month') {
    const [y, m] = monthStart.split('-').map(Number);
    const nextMonth =
      m === 12
        ? `${y + 1}-01-01`
        : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    return { from: monthStart, to: addCalendarDays(nextMonth, -1) };
  }
  if (preset === 'last_month') {
    const thisStart = monthStart;
    const lastTo = addCalendarDays(thisStart, -1);
    const lastFrom = istMonthStart(lastTo);
    return { from: lastFrom, to: lastTo };
  }
  // this quarter
  const [y, m] = asOfYmd.split('-').map(Number);
  const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
  const from = `${y}-${String(qStartMonth).padStart(2, '0')}-01`;
  const endMonth = qStartMonth + 2;
  const nextQ =
    endMonth === 12
      ? `${y + 1}-01-01`
      : `${y}-${String(endMonth + 1).padStart(2, '0')}-01`;
  return { from, to: addCalendarDays(nextQ, -1) };
}

export function asOfClockLabel(asOfYmd: string, useSimulated: boolean, now = new Date()): string {
  if (useSimulated) {
    return `As of ${asOfYmd} (simulated)`;
  }
  const ist = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const ymd = istYmdFromInstant(now);
  return `As of ${ist} IST · ${ymd}`;
}

/** Map attention / summary rules to Leads screen tabs. */
export function drillDownLeadsTab(
  rule: string
): 'overdue' | 'no_next_step' | 'stale' | null {
  if (rule === 'follow_up_overdue' || rule === 'overdue') return 'overdue';
  if (rule === 'no_next_step') return 'no_next_step';
  if (rule === 'stale') return 'stale';
  return null;
}

export function kpiProgress(actual: number, target: number | null): number | null {
  if (target == null || target <= 0) return null;
  return Math.min(100, Math.round((actual / target) * 100));
}

export function varianceCue(
  actual: number,
  target: number | null,
  higherIsBetter: boolean
): { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral' } {
  if (target == null) return { label: 'No target set', tone: 'neutral' };
  if (target === 0 && actual === 0) return { label: 'On pace', tone: 'neutral' };
  const delta = actual - target;
  const pct = target === 0 ? null : Math.round((delta / target) * 100);
  if (delta === 0) return { label: 'On target', tone: 'good' };
  const ahead = higherIsBetter ? delta > 0 : delta < 0;
  const absPct = pct == null ? '' : ` (${Math.abs(pct)}%)`;
  if (ahead) {
    return {
      label: higherIsBetter ? `Ahead${absPct}` : `Under target${absPct}`,
      tone: 'good',
    };
  }
  const mild = pct != null && Math.abs(pct) < 15;
  return {
    label: higherIsBetter ? `Behind${absPct}` : `Over target${absPct}`,
    tone: mild ? 'warn' : 'bad',
  };
}

export function formatHours(hours: number | null): string {
  if (hours == null || !Number.isFinite(hours)) return 'No data';
  return `${hours.toFixed(1)} h`;
}

export function formatPct(rate: number | null): string {
  if (rate == null) return 'No data';
  return `${rate}%`;
}

export function coverageLabel(ratio: number | null): string {
  if (ratio == null || !Number.isFinite(ratio)) return 'No data';
  return `${ratio.toFixed(1)}×`;
}
