import { runFix1Tests } from './fix1_completeFollowUp.test';
import { runFix2Tests } from './fix2_adminLookupAndSystemUser.test';
import { runFix3Tests } from './fix3_workingDaysEscalation.test';
import { runFix4Tests } from './fix4_nonWorkingDayPrompt.test';
import { runFix5Tests } from './fix5_archivedRestorePreviousStatus.test';
import { runFix6Tests } from './fix6_staleLeadNotificationOnce.test';
import './userManagementAndLeave.test';
import './leadAccess.test';
import './importExport.test';
import './reminderDigest.test';
import './sidebarNav.test';
import './uiDisplay.test';
import './encodingUtf8.test';
import './dashboardUi.test';

async function main() {
  console.log('===============================================================');
  console.log('  SSA Pre-Sales Tracker — All Bug Fix & Feature Test Suites');
  console.log('===============================================================\n');

  try {
    runFix1Tests();
    runFix2Tests();
    runFix3Tests();
    runFix4Tests();
    runFix5Tests();
    runFix6Tests();

    console.log('===============================================================');
    console.log('  SUCCESS: ALL BUG FIX & NEW FEATURE TEST SUITES PASSED (100%)');
    console.log('===============================================================');
  } catch (err: any) {
    console.error('\n❌ TEST FAILURE:', err?.message || err);
    process.exit(1);
  }
}

main();
