import { describe, expect, it } from 'vitest';
import { answer, createSession, selectStudyCards, setOrder, type QueueCard, type SessionState } from './queue';

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ids = Array.from({ length: 20 }, (_, i) => `c${i}`);
const all = (s: SessionState) => [...(s.currentId ? [s.currentId] : []), ...s.pending, ...s.completed];

describe('selectStudyCards', () => {
  const cards: QueueCard[] = [
    { id: 'a', order: 0, type: 'phrase' },
    { id: 'b', order: 1, type: 'vocab' },
    { id: 'c', order: 2, type: 'phrase' },
    { id: 'd', order: 3, type: 'phrase' },
    { id: 'e', order: 4, type: 'phrase' },
  ];
  const progress = new Map([
    ['e', { due: '2026-06-01' }],
    ['d', { due: '2026-07-01' }],
  ]);
  it('due + first N new, siddur order', () => {
    expect(selectStudyCards(cards, progress, '2026-06-10', { newLimit: 2, mode: 'both' })).toEqual(['a', 'b', 'e']);
  });
  it('mode filter', () => {
    expect(selectStudyCards(cards, progress, '2026-06-10', { newLimit: 1, mode: 'phrase' })).toEqual(['a', 'e']);
    expect(selectStudyCards(cards, progress, '2026-06-10', { newLimit: 5, mode: 'vocab' })).toEqual(['b']);
  });
  it('limit 0 gives only due', () => {
    expect(selectStudyCards(cards, progress, '2026-06-10', { newLimit: 0, mode: 'both' })).toEqual(['e']);
  });
});

describe('session', () => {
  it('siddur order', () => {
    const s = createSession(ids, 'siddur');
    expect(s.currentId).toBe('c0');
    expect(s.pending).toEqual(ids.slice(1));
  });
  it('shuffle changes order, keeps set', () => {
    const s = createSession(ids, 'shuffle', seeded(1));
    expect(all(s)).not.toEqual(ids);
    expect([...all(s)].sort()).toEqual([...ids].sort());
  });
  it('toggle mid-session keeps current/completed/reviewed', () => {
    let s = createSession(ids, 'siddur');
    s = answer(s, 'good');
    s = answer(s, 'easy');
    const sh = setOrder(s, 'shuffle', seeded(3));
    expect(sh.currentId).toBe(s.currentId);
    expect(sh.completed).toEqual(s.completed);
    expect(sh.reviewed).toBe(2);
    expect(sh.pending).not.toEqual(s.pending);
    expect([...sh.pending].sort()).toEqual([...s.pending].sort());
    const back = setOrder(sh, 'siddur');
    expect(back.pending).toEqual(s.pending);
  });
  it('is immutable', () => {
    const s = createSession(ids, 'siddur');
    const snap = JSON.stringify(s);
    answer(s, 'again');
    setOrder(s, 'shuffle');
    expect(JSON.stringify(s)).toBe(snap);
  });
  it('again reinserts at 3..5', () => {
    for (const [r, pos] of [[0, 3], [0.5, 4], [0.99, 5]] as const) {
      const s = createSession(ids, 'siddur');
      const n = answer(s, 'again', () => r);
      expect(n.reviewed).toBe(1);
      expect(n.completed).toEqual([]);
      expect(n.currentId).toBe('c1');
      expect(n.pending.indexOf('c0')).toBe(pos - 1);
    }
  });
  it('again with short pending appends', () => {
    const s = createSession(['x', 'y'], 'siddur');
    const n = answer(s, 'again', () => 0.9);
    expect(n.currentId).toBe('y');
    expect(n.pending).toEqual(['x']);
  });
  it('ends with null and never loses ids', () => {
    const rng = seeded(7);
    let s = createSession(ids, 'shuffle', rng);
    const ratings = ['again', 'good', 'hard', 'easy'] as const;
    let guard = 0;
    while (s.currentId !== null && guard++ < 1000) {
      s = answer(s, ratings[Math.floor(rng() * 4)], rng);
      const a = all(s);
      expect(new Set(a).size).toBe(a.length);
      expect([...a].sort()).toEqual([...ids].sort());
    }
    expect(s.currentId).toBeNull();
    expect(s.pending).toEqual([]);
    expect(s.completed.length).toBe(ids.length);
    expect(answer(s, 'good')).toBe(s);
  });
  it('empty session', () => {
    expect(createSession([], 'siddur').currentId).toBeNull();
  });
});
