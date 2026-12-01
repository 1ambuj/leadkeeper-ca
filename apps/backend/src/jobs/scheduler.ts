import { executeReminderJob } from './reminderJob';

export type SchedulerHandle = {
  stop: () => void;
};

/**
 * In-process scheduler (no Socket.io). Default every 5 minutes.
 * Disable with REMINDER_JOB_ENABLED=false.
 */
export function startReminderScheduler(): SchedulerHandle | null {
  const enabled = (process.env.REMINDER_JOB_ENABLED ?? 'true').toLowerCase();
  if (enabled === 'false' || enabled === '0' || process.env.NODE_ENV === 'test') {
    console.log('[jobs] reminder scheduler disabled');
    return null;
  }

  const intervalMs = Number(process.env.REMINDER_JOB_INTERVAL_MS || 5 * 60 * 1000);
  const safeInterval = Number.isFinite(intervalMs) && intervalMs >= 30_000
    ? intervalMs
    : 5 * 60 * 1000;

  console.log(`[jobs] reminder scheduler every ${Math.round(safeInterval / 1000)}s`);

  const tick = () => {
    executeReminderJob().then(
      (result) => {
        if (
          result.notificationsCreated > 0 ||
          result.emailsQueued > 0 ||
          result.emailDrain.sent > 0
        ) {
          console.log('[jobs] reminder tick', result);
        }
      },
      (err) => {
        console.error('[jobs] reminder tick failed', err);
      }
    );
  };

  // First run shortly after boot so deploy health is visible without waiting 5m.
  const bootDelay = setTimeout(tick, 15_000);
  const timer = setInterval(tick, safeInterval);

  return {
    stop: () => {
      clearTimeout(bootDelay);
      clearInterval(timer);
    },
  };
}
