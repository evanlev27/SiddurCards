import { describe, expect, it } from 'vitest';
import { newProgress, previewIntervals, review, type CardProgress } from './sm2';

const T = '2026-03-07';
const st = (o: Partial<CardProgress>): CardProgress => ({ ...newProgress('c', T), ...o });

describe('sm2', () => {
  it('newProgress', () => {
    expect(newProgress('c', T)).toEqual({ cardId: 'c', easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, due: T, lastReviewed: null });
  });
  it('new card transitions', () => {
    const p = newProgress('c', T);
    expect(review(p, 'good', T, 5)).toMatchObject({ interval: 1, repetitions: 1, easeFactor: 2.5, due: '2026-03-08', lastReviewed: 5 });
    expect(review(p, 'hard', T)).toMatchObject({ interval: 1, repetitions: 1, easeFactor: 2.35 });
    expect(review(p, 'easy', T)).toMatchObject({ interval: 4, repetitions: 1, easeFactor: 2.65, due: '2026-03-11' });
    expect(review(p, 'again', T)).toMatchObject({ interval: 0, repetitions: 0, lapses: 1, easeFactor: 2.3, due: T });
  });
  it('second and later reps', () => {
    expect(review(st({ repetitions: 1, interval: 1 }), 'good', T)).toMatchObject({ interval: 6, repetitions: 2, due: '2026-03-13' });
    expect(review(st({ repetitions: 2, interval: 6 }), 'good', T).interval).toBe(15);
    expect(review(st({ repetitions: 2, interval: 6 }), 'hard', T).interval).toBe(7);
    expect(review(st({ repetitions: 2, interval: 6 }), 'easy', T).interval).toBe(20);
    expect(review(st({ repetitions: 3, interval: 15 }), 'hard', T).interval).toBe(18);
  });
  it('again resets reps, keeps lapses counting', () => {
    const p = review(st({ repetitions: 4, interval: 30, lapses: 2 }), 'again', T);
    expect(p).toMatchObject({ repetitions: 0, lapses: 3, interval: 0, due: T });
  });
  it('EF floor', () => {
    let p = newProgress('c', T);
    for (let i = 0; i < 30; i++) p = review(p, 'again', T);
    expect(p.easeFactor).toBe(1.3);
    expect(review(p, 'hard', T).easeFactor).toBe(1.3);
  });
  it('hard <= good < easy invariant', () => {
    for (let reps = 0; reps <= 10; reps++)
      for (let interval = 0; interval <= 400; interval += 3)
        for (let ef = 1.3; ef <= 3.0001; ef += 0.1) {
          const v = previewIntervals(st({ repetitions: reps, interval, easeFactor: ef }));
          expect(v.hard).toBeLessThanOrEqual(v.good);
          expect(v.good).toBeLessThan(v.easy);
        }
  });
  it('due math across DST', () => {
    expect(review(st({ repetitions: 1, interval: 1 }), 'good', '2026-03-07').due).toBe('2026-03-13');
  });
});
