import { describe, expect, it } from 'vitest';
import { countCards, formatInterval, studyCount } from './counts';

describe('counts', () => {
  it('counts due, fresh and total', () => {
    const cards = ['a', 'b', 'c', 'd'].map((id, order) => ({ id, order, type: 'phrase' as const }));
    const progress = new Map([
      ['a', { due: '2026-06-01' }],
      ['b', { due: '2026-06-20' }],
    ]);
    const c = countCards(cards, progress, '2026-06-10');
    expect(c).toEqual({ due: 1, fresh: 2, total: 4 });
    expect(studyCount(c, 1)).toBe(2);
    expect(studyCount(c, -5)).toBe(1);
  });
  it('formats intervals', () => {
    expect([0, 1, 29, 30, 90, 364, 365, 730].map(formatInterval)).toEqual(['now', '1d', '29d', '1 mo', '3 mo', '12 mo', '1y', '2y']);
  });
});
