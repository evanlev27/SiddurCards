import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from './dates';
import { applyReview, currentStreak, isSaturday, last7, longestStreak, restRules } from './streak';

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

describe('Shabbat rest days', () => {
  const rest = { rest: isSaturday };
  // 2026-06-05 Fri, 06-06 Sat, 06-07 Sun, 06-08 Mon
  it('identifies Saturday', () => {
    expect(isSaturday('2026-06-06')).toBe(true);
    expect(isSaturday('2026-06-05')).toBe(false);
  });
  it('an unmet Saturday bridges Friday and Sunday', () => {
    expect(currentStreak(['2026-06-05', '2026-06-07'], '2026-06-07', rest)).toBe(2);
    expect(currentStreak(['2026-06-05', '2026-06-07'], '2026-06-07')).toBe(1);
  });
  it('an unmet Saturday today keeps the Friday run alive', () => {
    expect(currentStreak(['2026-06-04', '2026-06-05'], '2026-06-06', rest)).toBe(2);
    expect(currentStreak(['2026-06-04', '2026-06-05'], '2026-06-06')).toBe(2);
  });
  it('with rest off, a missed Saturday breaks the streak', () => {
    expect(currentStreak(['2026-06-05', '2026-06-07'], '2026-06-08')).toBe(1);
    expect(currentStreak(['2026-06-05', '2026-06-07', '2026-06-08'], '2026-06-08')).toBe(2);
  });
  it('a kept Saturday counts normally', () => {
    expect(currentStreak(['2026-06-05', '2026-06-06', '2026-06-07'], '2026-06-07', rest)).toBe(3);
  });
  it('two consecutive missed non-rest days break the streak', () => {
    expect(currentStreak(['2026-06-01', '2026-06-04'], '2026-06-04', rest)).toBe(1);
    expect(currentStreak(['2026-06-03'], '2026-06-08', rest)).toBe(0);
  });
  it('a Monday-only gap after the weekend is not bridged', () => {
    expect(currentStreak(['2026-06-05'], '2026-06-09', rest)).toBe(0);
  });
  it('longest streak bridges rest days', () => {
    expect(longestStreak(['2026-06-04', '2026-06-05', '2026-06-07', '2026-06-08'], rest)).toBe(4);
    expect(longestStreak(['2026-06-04', '2026-06-05', '2026-06-07', '2026-06-08'])).toBe(2);
    expect(longestStreak(['2026-06-01', '2026-06-03'], rest)).toBe(1);
  });
});

describe('calendar states', () => {
  it('classifies met, rest, missed, today', () => {
    const days = last7(['2026-06-04', '2026-06-08', '2026-06-09'], '2026-06-10', { rest: isSaturday });
    expect(days.map((d) => d.state)).toEqual(['met', 'missed', 'rest', 'missed', 'met', 'met', 'today']);
    expect(days.map((d) => d.dayKey)[6]).toBe('2026-06-10');
    const today = last7([], '2026-06-10', { rest: isSaturday });
    expect(today[6].state).toBe('today');
    expect(today[6].met).toBe(false);
  });
});

describe('restRules (Shabbat + Yom Tov)', () => {
  const on = { shabbatRest: true, yomTovRest: true, israel: false };
  // 2025-10-01 Wed, 10-02 Thu = Yom Kippur, 10-03 Fri, 10-04 Sat, 10-05 Sun
  const kept = ['2025-10-01', '2025-10-03', '2025-10-05'];
  it('bridges Yom Kippur and Shabbat', () => {
    expect(currentStreak(kept, '2025-10-05', restRules(on))).toBe(3);
    expect(longestStreak(kept, restRules(on))).toBe(3);
  });
  it('turning Yom Tov off breaks the streak at Yom Kippur', () => {
    expect(currentStreak(kept, '2025-10-05', restRules({ ...on, yomTovRest: false }))).toBe(2);
    expect(longestStreak(kept, restRules({ ...on, yomTovRest: false }))).toBe(2);
  });
  it('turning Shabbat off breaks it at Saturday', () => {
    expect(currentStreak(kept, '2025-10-05', restRules({ ...on, shabbatRest: false }))).toBe(1);
  });
  it('labels rest days; Yom Tov wins over Shabbat; Israel keeps one day', () => {
    const r = restRules(on);
    expect(r.restLabel!('2025-10-02')).toBe('Yom Kippur');
    expect(r.restLabel!('2025-10-04')).toBe('Shabbat');
    expect(r.restLabel!('2025-10-03')).toBeNull();
    expect(restRules(on).restLabel!('2026-09-12')).toBe('Rosh Hashanah');
    expect(restRules({ ...on, israel: true }).rest!('2025-10-08')).toBe(false);
    expect(restRules(on).rest!('2025-10-08')).toBe(true);
  });
  it('shows the rest label in the calendar', () => {
    const days = last7(kept, '2025-10-05', restRules(on));
    expect(days.find((d) => d.dayKey === '2025-10-02')!.state).toBe('rest');
    expect(days.find((d) => d.dayKey === '2025-10-04')!.state).toBe('rest');
  });
});
