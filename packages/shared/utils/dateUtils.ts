import { APP_CONFIG } from '../config/appConfig';
import { Holiday } from '../types';

/**
 * Normalizes holidays input to a Set of YYYY-MM-DD strings.
 */
function normalizeHolidays(holidays?: (string | Holiday)[]): Set<string> {
  const set = new Set<string>();
  if (!holidays) {
    APP_CONFIG.holidays.forEach((h) => set.add(h));
    return set;
  }
  holidays.forEach((h) => {
    if (typeof h === 'string') {
      set.add(h);
    } else if (h && h.date) {
      set.add(h.date);
    }
  });
  return set;
}

/**
 * Parses YYYY-MM-DD to a UTC Date without timezone distortion.
 */
export function parseDateOnlyUTC(dateStr: string): Date {
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

/**
 * Formats a Date to YYYY-MM-DD string in UTC.
 */
export function formatDateOnlyUTC(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Checks whether a given date is a working day based on firm configuration.
 * Default working days: Monday (1) to Saturday (6). Sunday (0) is off.
 */
export function isWorkingDay(
  dateInput: string | Date,
  workingDays: number[] = APP_CONFIG.workingDays,
  holidays?: (string | Holiday)[]
): boolean {
  const d = typeof dateInput === 'string' ? parseDateOnlyUTC(dateInput) : dateInput;
  if (isNaN(d.getTime())) return false;

  const dayOfWeek = d.getUTCDay();
  if (!workingDays.includes(dayOfWeek)) {
    return false;
  }

  const dateStr = formatDateOnlyUTC(d);
  const holidaySet = normalizeHolidays(holidays);
  if (holidaySet.has(dateStr)) {
    return false;
  }

  return true;
}

/**
 * Returns a human-readable reason if a date is a non-working day, or null if it's a working day.
 */
export function getNonWorkingDayReason(
  dateInput: string | Date,
  workingDays: number[] = APP_CONFIG.workingDays,
  holidays?: (string | Holiday)[]
): string | null {
  const d = typeof dateInput === 'string' ? parseDateOnlyUTC(dateInput) : dateInput;
  if (isNaN(d.getTime())) return null;

  const dayOfWeek = d.getUTCDay();
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  if (!workingDays.includes(dayOfWeek)) {
    return dayNames[dayOfWeek];
  }

  const dateStr = formatDateOnlyUTC(d);
  if (holidays) {
    for (const h of holidays) {
      if (typeof h === 'string' && h === dateStr) {
        return 'Public Holiday';
      } else if (typeof h !== 'string' && h.date === dateStr) {
        return h.name || 'Public Holiday';
      }
    }
  }

  return null;
}

/**
 * Finds the next working day starting strictly after the input date (or starting from it if advanceFromCurrent is false).
 */
export function getNextWorkingDay(
  dateInput: string | Date,
  workingDays: number[] = APP_CONFIG.workingDays,
  holidays?: (string | Holiday)[],
  advanceFromCurrent = false
): string {
  const d = typeof dateInput === 'string' ? parseDateOnlyUTC(dateInput) : new Date(dateInput.getTime());

  if (advanceFromCurrent) {
    d.setUTCDate(d.getUTCDate() + 1);
  }

  while (!isWorkingDay(d, workingDays, holidays)) {
    d.setUTCDate(d.getUTCDate() + 1);
  }

  return formatDateOnlyUTC(d);
}

/**
 * Adds working days to a start date, skipping non-working days (Sundays and holidays).
 * Returns the date as a YYYY-MM-DD string.
 */
export function addWorkingDays(
  startDateInput: string | Date,
  daysToAdd: number,
  workingDays: number[] = APP_CONFIG.workingDays,
  holidays?: (string | Holiday)[]
): string {
  const current = typeof startDateInput === 'string' ? parseDateOnlyUTC(startDateInput) : new Date(startDateInput.getTime());
  let added = 0;

  while (added < daysToAdd) {
    current.setUTCDate(current.getUTCDate() + 1);
    if (isWorkingDay(current, workingDays, holidays)) {
      added++;
    }
  }

  return formatDateOnlyUTC(current);
}

/**
 * Calculates working days overdue, taking due date AND due time into account (Requirement 3).
 * If currentDate and dueTime haven't passed yet, returns 0.
 * If overdue, counts working days strictly between dueDate and currentDate.
 */
export function countWorkingDaysOverdue(
  dueDateStr: string,
  dueTimeStr: string | undefined,
  currentSimulatedDate: string,
  currentSimulatedTime = '18:00',
  workingDays: number[] = APP_CONFIG.workingDays,
  holidays?: (string | Holiday)[]
): number {
  const dueTime = dueTimeStr || APP_CONFIG.defaultFollowUpTime;
  const dueDateTime = new Date(`${dueDateStr.slice(0, 10)}T${dueTime}:00Z`).getTime();
  const currentDateTime = new Date(`${currentSimulatedDate.slice(0, 10)}T${currentSimulatedTime}:00Z`).getTime();

  if (currentDateTime < dueDateTime) {
    return 0; // Not overdue yet
  }

  // If same day but time passed:
  if (currentSimulatedDate === dueDateStr.slice(0, 10)) {
    return 0; // Due today
  }

  // Count working days strictly after dueDate up to currentSimulatedDate
  let workingDaysCount = 0;
  const cursor = parseDateOnlyUTC(dueDateStr);
  const target = parseDateOnlyUTC(currentSimulatedDate);

  while (cursor.getTime() < target.getTime()) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isWorkingDay(cursor, workingDays, holidays)) {
      workingDaysCount++;
    }
  }

  return workingDaysCount;
}

/**
 * Formats any UTC date or ISO string to Indian Standard Time (IST).
 */
export function formatIST(
  dateInput: string | Date | undefined | null,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '';

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: APP_CONFIG.timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  };

  return d.toLocaleString('en-IN', { ...defaultOptions, ...options });
}

/**
 * Formats a date to IST date only (e.g. "9 Oct 2026, Fri").
 */
export function formatISTDateOnly(
  dateInput: string | Date | undefined | null,
  includeWeekday = true
): string {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '';

  return d.toLocaleDateString('en-IN', {
    timeZone: APP_CONFIG.timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(includeWeekday ? { weekday: 'short' } : {}),
  });
}

/**
 * Converts a Date or string to a standardized UTC ISO string.
 */
export function toUTCISOString(dateInput: string | Date = new Date()): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return d.toISOString();
}

/**
 * Calculates the difference in full calendar days between two dates.
 */
export function getDaysDifference(currentDateStr: string, targetDateStr: string): number {
  const curr = parseDateOnlyUTC(currentDateStr).getTime();
  const target = parseDateOnlyUTC(targetDateStr).getTime();
  return Math.floor((curr - target) / (1000 * 60 * 60 * 24));
}

/**
 * Checks if a user is currently marked on leave on a given date.
 */
export function isUserOnLeave(
  user?: { onLeaveFrom?: string; onLeaveTo?: string; active?: boolean } | null,
  dateStr?: string
): boolean {
  if (!user || !user.onLeaveFrom || !user.onLeaveTo) return false;
  const targetDate = (dateStr || new Date().toISOString()).slice(0, 10);
  return targetDate >= user.onLeaveFrom && targetDate <= user.onLeaveTo;
}

