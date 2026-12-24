import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from './dates';
import { applyReview, currentStreak, last7, longestStreak } from './streak';

const run = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));

describe('streak', () => {
  it('empty', () => {
    expect(currentStreak([], '2026-06-10')).toBe(0);
    expect(longestStreak([])).toBe(0);
  });
  it('today only / yesterday only (grace)', () => {
    expect(currentStreak(['2026-06-10'], '2026-06-10')).toBe(1);
    expect(currentStreak(['2026-06-09'], '2026-06-10')).toBe(1);
    expect(currentStreak(['2026-06-08'], '2026-06-10')).toBe(0);
  });
  it('gap breaks streak', () => {
    expect(currentStreak(['2026-06-10', '2026-06-09', '2026-06-07', '2026-06-06'], '2026-06-10')).toBe(2);
  });
  it('spans DST spring-forward', () => {
    expect(currentStreak(run('2026-03-06', 5), '2026-03-10')).toBe(5);
    expect(longestStreak(run('2026-03-06', 5))).toBe(5);
  });
  it('spans DST fall-back', () => {
    expect(currentStreak(run('2026-10-30', 5), '2026-11-03')).toBe(5);
    expect(longestStreak(run('2026-10-30', 5))).toBe(5);
  });
  it('year boundary', () => {
    expect(currentStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3);
    expect(longestStreak(['2026-12-31', '2027-01-01'])).toBe(2);
  });
  it('local midnight boundary', () => {
    expect(dayKey(new Date(2026, 5, 1, 23, 59))).not.toBe(dayKey(new Date(2026, 5, 2, 0, 1)));
    expect(addDays(dayKey(new Date(2026, 5, 1, 23, 59)), 1)).toBe(dayKey(new Date(2026, 5, 2, 0, 1)));
  });
  it('goal freezing', () => {
    let s = applyReview(undefined, '2026-06-10', 2);
    expect(s).toEqual({ dayKey: '2026-06-10', reviews: 1, goalMet: false });
    s = applyReview(s, '2026-06-10', 2);
    expect(s.goalMet).toBe(true);
    s = applyReview(s, '2026-06-10', 100);
    expect(s).toMatchObject({ reviews: 3, goalMet: true });
  });
  it('longest vs current', () => {
    const days = [...run('2026-05-01', 5), ...run('2026-06-08', 2)];
    expect(longestStreak(days)).toBe(5);
    expect(currentStreak(days, '2026-06-09')).toBe(2);
  });
  it('last7', () => {
    const r = last7(['2026-06-10', '2026-06-08'], '2026-06-10');
    expect(r).toHaveLength(7);
    expect(r[0].dayKey).toBe('2026-06-04');
    expect(r[6]).toMatchObject({ dayKey: '2026-06-10', met: true, isToday: true, weekday: 'Wed' });
    expect(r[4]).toMatchObject({ met: true, weekday: 'Mon' });
    expect(r.filter((x) => x.isToday)).toHaveLength(1);
  });
});
