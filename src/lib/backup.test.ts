import { describe, expect, it } from 'vitest';
import { backupReminder, snoozeUntil } from './backup';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 5, 10);

describe('backupReminder', () => {
  it('shows when there was never a backup and the user has 50+ reviews', () => {
    expect(backupReminder({ now: NOW, totalReviews: 50 })).toEqual({ show: true, daysAgo: null });
  });
  it('stays hidden below 50 reviews', () => {
    expect(backupReminder({ now: NOW, totalReviews: 49 }).show).toBe(false);
  });
  it('shows when the last backup is older than 30 days, and reports its age', () => {
    expect(backupReminder({ now: NOW, lastBackupAt: NOW - 31 * DAY, totalReviews: 80 })).toEqual({ show: true, daysAgo: 31 });
  });
  it('stays hidden for a recent backup', () => {
    expect(backupReminder({ now: NOW, lastBackupAt: NOW - 30 * DAY, totalReviews: 500 }).show).toBe(false);
    expect(backupReminder({ now: NOW, lastBackupAt: NOW - 2 * DAY, totalReviews: 500 }).show).toBe(false);
  });
  it('stays hidden while snoozed and returns after the snooze', () => {
    expect(backupReminder({ now: NOW, totalReviews: 99, snoozeUntil: snoozeUntil(NOW) }).show).toBe(false);
    expect(backupReminder({ now: NOW + 7 * DAY + 1, totalReviews: 99, snoozeUntil: snoozeUntil(NOW) }).show).toBe(true);
  });
});
