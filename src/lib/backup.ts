const DAY = 86_400_000;

export const BACKUP_MAX_AGE_DAYS = 30;
export const BACKUP_MIN_REVIEWS = 50;
export const BACKUP_SNOOZE_DAYS = 7;

/** Whether to nudge the user to export a backup, and how long ago the last one was. */
export function backupReminder(opts: { now: number; lastBackupAt?: number; snoozeUntil?: number; totalReviews: number }): {
  show: boolean;
  daysAgo: number | null;
} {
  const { now, lastBackupAt, snoozeUntil, totalReviews } = opts;
  const daysAgo = lastBackupAt ? Math.floor((now - lastBackupAt) / DAY) : null;
  const stale = lastBackupAt === undefined || now - lastBackupAt > BACKUP_MAX_AGE_DAYS * DAY;
  return { show: stale && totalReviews >= BACKUP_MIN_REVIEWS && now > (snoozeUntil ?? 0), daysAgo };
}

export const snoozeUntil = (now: number): number => now + BACKUP_SNOOZE_DAYS * DAY;
