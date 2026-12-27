import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { countCards } from '../lib/counts';
import { addDays, dayKey } from '../lib/dates';
import { level } from '../lib/knowledge';
import { selectStudyCards } from '../lib/queue';
import { currentStreak, isSaturday } from '../lib/streak';
import { SiddurDB, db, setDb } from './db';
import {
  addCustomWord,
  addWord,
  clearKnowledge,
  deleteCustomWord,
  getKeptDays,
  getProgressMap,
  recordReview,
  removeWord,
  restoreWord,
  setKnowledge,
  updateSettings,
} from './repo';

const NOW = new Date(2026, 5, 10, 12, 0); // Wednesday
const TODAY = dayKey(NOW);

beforeEach(async () => {
  await db.delete();
  setDb(new SiddurDB());
  await db.open();
});

describe('knowledge override', () => {
  it('sets the level and schedule, and clearing keeps the schedule', async () => {
    await setKnowledge('c1', 3, NOW);
    let p = (await db.progress.get('c1'))!;
    expect(p).toMatchObject({ override: 3, interval: 21, due: addDays(TODAY, 21) });
    expect(level(p)).toBe(3);
    await clearKnowledge('c1');
    p = (await db.progress.get('c1'))!;
    expect(p.override).toBeUndefined();
    expect(p.interval).toBe(21);
  });

  it('the next real review clears the override', async () => {
    await setKnowledge('c1', 4, NOW);
    await recordReview('c1', 'good', NOW);
    const p = (await db.progress.get('c1'))!;
    expect('override' in p).toBe(false);
    expect(p.interval).toBeGreaterThan(90);
  });
});

describe('remove / restore / add', () => {
  it('removeWord suspends (creating progress if needed) and restore undoes it', async () => {
    await removeWord('w1', NOW);
    expect((await db.progress.get('w1'))?.suspended).toBe(true);
    await restoreWord('w1');
    expect(await db.progress.get('w1')).toBeUndefined();
  });

  it('restoring a studied or added word keeps its row', async () => {
    await recordReview('w1', 'good', NOW);
    await removeWord('w1', NOW);
    await restoreWord('w1');
    expect(await db.progress.get('w1')).toMatchObject({ cardId: 'w1', interval: 1 });
    expect('suspended' in (await db.progress.get('w1'))!).toBe(false);
    await addWord('w2', NOW);
    await removeWord('w2', NOW);
    await restoreWord('w2');
    expect((await db.progress.get('w2'))?.added).toBe(true);
  });

  it('addWord creates progress due today flagged added, and unsuspends', async () => {
    await removeWord('w3', NOW);
    await addWord('w3', NOW);
    expect(await db.progress.get('w3')).toMatchObject({ added: true, due: TODAY, lastReviewed: null });
    expect('suspended' in (await db.progress.get('w3'))!).toBe(false);
  });

  it('suspended cards are excluded from queues and counts', async () => {
    await removeWord('a', NOW);
    await recordReview('b', 'again', NOW);
    const progress = await getProgressMap();
    const cards = ['a', 'b', 'c'].map((id, order) => ({ id, order }));
    expect(selectStudyCards(cards, progress, TODAY, { newLimit: 5 })).toEqual(['b', 'c']);
    expect(countCards(cards, progress, TODAY)).toEqual({ due: 1, fresh: 1, total: 2 });
  });
});

describe('custom words', () => {
  it('validates input', async () => {
    await expect(addCustomWord({ he: 'friend', en: 'x' })).rejects.toThrow(/Hebrew/);
    await expect(addCustomWord({ he: 'חָבֵר', en: '  ' })).rejects.toThrow(/English/);
    expect(await db.customDecks.count()).toBe(0);
  });

  it('creates the My Words deck, a vocab card and due-today progress', async () => {
    const id = await addCustomWord({ he: ' חָבֵר ', en: ' friend ', notes: 'n' }, NOW);
    const id2 = await addCustomWord({ he: 'בַּיִת', en: 'house' }, NOW);
    expect(id).not.toBe(id2);
    expect(await db.customDecks.get('my-words')).toMatchObject({ title: 'My Words' });
    expect(await db.customDecks.count()).toBe(1);
    expect(await db.customCards.get(id)).toMatchObject({ he: 'חָבֵר', en: 'friend', notes: 'n', deckId: 'my-words', order: 0 });
    expect((await db.customCards.get(id2))?.order).toBe(1);
    expect(await db.progress.get(id)).toMatchObject({ added: true, due: TODAY });
  });

  it('deleteCustomWord removes card and progress, and the empty deck', async () => {
    const id = await addCustomWord({ he: 'חָבֵר', en: 'friend' }, NOW);
    await deleteCustomWord(id);
    expect(await db.customCards.count()).toBe(0);
    expect(await db.progress.count()).toBe(0);
    expect(await db.customDecks.count()).toBe(0);
  });
});

describe('kept days', () => {
  it('only goal-met days count; stored excused flags are ignored', async () => {
    await db.dailyStats.put({ dayKey: '2026-06-09', reviews: 0, goalMet: false, excused: true } as never);
    await db.dailyStats.put({ dayKey: '2026-06-08', reviews: 10, goalMet: true });
    expect(await getKeptDays()).toEqual(['2026-06-08']);
  });

  it('feeds the streak: Friday + Sunday with Shabbat rest', async () => {
    await updateSettings({ dailyGoal: 1 });
    await recordReview('a', 'good', new Date(2026, 5, 5, 12)); // Fri
    await recordReview('b', 'good', new Date(2026, 5, 7, 12)); // Sun
    const kept = await getKeptDays();
    expect(currentStreak(kept, '2026-06-07', { rest: isSaturday })).toBe(2);
    expect(currentStreak(kept, '2026-06-07')).toBe(1);
  });
});
