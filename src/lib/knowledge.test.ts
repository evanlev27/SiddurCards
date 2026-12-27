import { describe, expect, it } from 'vitest';
import { applyOverride, autoLevel, clearOverride, level, levelLabel } from './knowledge';
import { newProgress, review, type CardProgress } from './sm2';

const T = '2026-06-10';
const p = (interval: number, lastReviewed: number | null = 1): CardProgress => ({ ...newProgress('c', T), interval, lastReviewed });

describe('autoLevel', () => {
  it('has the documented thresholds', () => {
    expect(autoLevel(undefined)).toBe(0);
    expect(autoLevel(newProgress('c', T))).toBe(0);
    expect(autoLevel(p(5, null))).toBe(0);
    expect([0, 1, 2].map((i) => autoLevel(p(i)))).toEqual([1, 1, 1]);
    expect([3, 13].map((i) => autoLevel(p(i)))).toEqual([2, 2]);
    expect([14, 59].map((i) => autoLevel(p(i)))).toEqual([3, 3]);
    expect([60, 400].map((i) => autoLevel(p(i)))).toEqual([4, 4]);
  });
  it('override wins and labels match', () => {
    expect(level({ ...p(100), override: 1 })).toBe(1);
    expect(levelLabel(undefined)).toBe('New');
    expect(levelLabel(p(20))).toBe('Known');
    expect(levelLabel(p(90))).toBe('Mastered');
  });
});

describe('applyOverride', () => {
  it.each([
    [1, 1, 1, '2026-06-10'],
    [2, 7, 2, '2026-06-17'],
    [3, 21, 3, '2026-07-01'],
    [4, 90, 4, '2026-09-08'],
  ] as const)('level %i sets interval %i, reps %i, due %s', (lvl, interval, repetitions, due) => {
    const r = applyOverride(p(1), 'c', lvl, T, 500);
    expect(r).toMatchObject({ interval, repetitions, due, override: lvl, lastReviewed: 500 });
    expect(level(r)).toBe(lvl);
  });
  it('creates progress for unseen cards and is no longer New', () => {
    const r = applyOverride(undefined, 'x', 3, T, 42);
    expect(r).toMatchObject({ cardId: 'x', easeFactor: 2.5, lapses: 0, lastReviewed: 42 });
    expect(autoLevel(r)).toBe(3);
  });
  it('keeps ease factor, lapses and flags', () => {
    const r = applyOverride({ ...p(5), easeFactor: 1.9, lapses: 3, added: true, suspended: false }, 'c', 2, T);
    expect(r).toMatchObject({ easeFactor: 1.9, lapses: 3, added: true });
  });
  it('clearOverride keeps the schedule', () => {
    const r = clearOverride(applyOverride(p(1), 'c', 3, T));
    expect(r.override).toBeUndefined();
    expect(r.interval).toBe(21);
    expect('override' in r).toBe(false);
  });
  it('the next real review keeps scheduling from the override', () => {
    const r = review(applyOverride(p(1), 'c', 3, T), 'good', T);
    expect(r.interval).toBe(Math.round(21 * 2.5));
  });
});
