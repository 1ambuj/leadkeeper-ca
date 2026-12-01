import { isWorkingDay, getNonWorkingDayReason, getNextWorkingDay } from '@shared/utils/dateUtils';
import { Holiday } from '@shared/types';

export function runFix4Tests() {
  console.log('--- Running Fix 4 Tests: Sunday and Holiday detection & Next Working Day ---');

  // Firm working days: Mon-Sat (1 to 6). Sunday (0) is off.
  const workingDays = [1, 2, 3, 4, 5, 6];
  const holidays: Holiday[] = [
    { id: 'hol-1', date: '2026-10-02', name: 'Gandhi Jayanti' },
    { id: 'hol-2', date: '2026-10-20', name: 'Dussehra' },
  ];

  // Test 1: Sunday detection
  // 2026-10-11 is Sunday
  const sundayReason = getNonWorkingDayReason('2026-10-11', workingDays, holidays);
  if (sundayReason !== 'Sunday') {
    throw new Error(`Expected reason 'Sunday', got '${sundayReason}'`);
  }
  console.log('✓ Correctly identified Sunday as non-working day');

  // Test 2: Holiday detection
  // 2026-10-20 is Dussehra
  const holidayReason = getNonWorkingDayReason('2026-10-20', workingDays, holidays);
  if (holidayReason !== 'Dussehra') {
    throw new Error(`Expected reason 'Dussehra', got '${holidayReason}'`);
  }
  console.log('✓ Correctly identified Dussehra as public holiday');

  // Test 3: Normal working day
  // 2026-10-12 is Monday
  const mondayReason = getNonWorkingDayReason('2026-10-12', workingDays, holidays);
  if (mondayReason !== null) {
    throw new Error(`Expected null for Monday, got '${mondayReason}'`);
  }
  console.log('✓ Correctly returned null for standard working day (Monday)');

  // Test 4: getNextWorkingDay from Sunday moves to Monday
  const nextFromSunday = getNextWorkingDay('2026-10-11', workingDays, holidays);
  if (nextFromSunday !== '2026-10-12') {
    throw new Error(`Expected next working day to be 2026-10-12 (Monday), got ${nextFromSunday}`);
  }
  console.log('✓ Next working day from Sunday correctly moved to Monday (2026-10-12)');

  // Test 5: getNextWorkingDay from a holiday
  // 2026-10-02 is Gandhi Jayanti (Friday). Saturday 2026-10-03 is active working day.
  const nextFromHoliday = getNextWorkingDay('2026-10-02', workingDays, holidays);
  if (nextFromHoliday !== '2026-10-03') {
    throw new Error(`Expected next working day to be 2026-10-03, got ${nextFromHoliday}`);
  }
  console.log('✓ Next working day from Friday holiday correctly moved to Saturday (2026-10-03)');

  console.log('Fix 4 Tests Passed!\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runFix4Tests();
}
