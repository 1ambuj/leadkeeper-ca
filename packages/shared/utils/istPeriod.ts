/**
 * Indian Standard Time helpers (Asia/Kolkata, UTC+05:30, no DST).
 * All YYYY-MM-DD period membership uses the IST calendar date of an instant.
 */

export const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertYmd(value: string, label = 'date'): string {
  if (!YMD_RE.test(value)) {
    throw new Error(`${label} must be YYYY-MM-DD`);
  }
  return value;
}

/** Instant → IST calendar YYYY-MM-DD. */
export function istYmdFromInstant(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today's calendar date in India (Asia/Kolkata). Pass `now` only in tests. */
export function todayIstYmd(now: Date = new Date()): string {
  return istYmdFromInstant(now);
}

/** Start of IST day as UTC Date (00:00:00.000 IST). */
export function startOfIstDayUtc(ymd: string): Date {
  assertYmd(ymd);
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS);
}

/** End of IST day as UTC Date (23:59:59.999 IST). */
export function endOfIstDayUtc(ymd: string): Date {
  assertYmd(ymd);
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS);
}

export function addCalendarDays(ymd: string, days: number): string {
  assertYmd(ymd);
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + days);
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function daysInclusive(from: string, to: string): number {
  assertYmd(from, 'from');
  assertYmd(to, 'to');
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const start = Date.UTC(fy, fm - 1, fd);
  const end = Date.UTC(ty, tm - 1, td);
  return Math.floor((end - start) / 86_400_000) + 1;
}

/** Elapsed days in [from,to] as of asOf (inclusive), capped to the period. */
export function elapsedDaysInPeriod(from: string, to: string, asOf: string): number {
  const end = asOf < from ? from : asOf > to ? to : asOf;
  if (end < from) return 0;
  return daysInclusive(from, end);
}

export function isYmdInRange(ymd: string, from: string, to: string): boolean {
  return ymd >= from && ymd <= to;
}

export function instantInPeriod(
  instant: string | Date,
  from: string,
  to: string
): boolean {
  const ymd = istYmdFromInstant(instant);
  return Boolean(ymd) && isYmdInRange(ymd, from, to);
}

/** Monday-start IST week containing ymd. */
export function istWeekContaining(ymd: string): { weekStart: string; weekEnd: string } {
  assertYmd(ymd);
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dow = utc.getUTCDay(); // 0=Sun
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const weekStart = addCalendarDays(ymd, mondayOffset);
  const weekEnd = addCalendarDays(weekStart, 6);
  return { weekStart, weekEnd };
}

/** Every Monday-start week that overlaps [from, to] (clipped to the period). */
export function listIstWeeksInPeriod(
  from: string,
  to: string
): Array<{ weekStart: string; weekEnd: string; labelStart: string; labelEnd: string }> {
  assertYmd(from, 'from');
  assertYmd(to, 'to');
  const weeks: Array<{
    weekStart: string;
    weekEnd: string;
    labelStart: string;
    labelEnd: string;
  }> = [];
  let cursor = istWeekContaining(from).weekStart;
  const lastWeekStart = istWeekContaining(to).weekStart;
  while (cursor <= lastWeekStart) {
    const weekEnd = addCalendarDays(cursor, 6);
    const labelStart = cursor < from ? from : cursor;
    const labelEnd = weekEnd > to ? to : weekEnd;
    weeks.push({ weekStart: cursor, weekEnd, labelStart, labelEnd });
    cursor = addCalendarDays(cursor, 7);
  }
  return weeks;
}

/** First day of the IST month containing ymd. */
export function istMonthStart(ymd: string): string {
  assertYmd(ymd);
  return `${ymd.slice(0, 7)}-01`;
}

export function validatePeriodRange(
  from: string,
  to: string,
  maxDays = 366
): { ok: true } | { ok: false; error: string } {
  if (!YMD_RE.test(from) || !YMD_RE.test(to)) {
    return { ok: false, error: 'from and to must be YYYY-MM-DD' };
  }
  if (from > to) {
    return { ok: false, error: 'from must be on or before to' };
  }
  const days = daysInclusive(from, to);
  if (days > maxDays) {
    return { ok: false, error: `Period cannot exceed ${maxDays} days` };
  }
  return { ok: true };
}
