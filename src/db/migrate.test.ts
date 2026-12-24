import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { SiddurDB, db, setDb } from './db';
import { migrateLegacyProgress } from './migrate';
import type { CardProgress } from '../lib/sm2';

const row = (cardId: string, interval: number, lastReviewed: number | null = null): CardProgress => ({
  cardId,
  easeFactor: 2.5,
  interval,
  repetitions: 2,
  lapses: 0,
  due: '2026-06-10',
  lastReviewed,
});

const cards = [
  { id: 'l:walk', aliases: ['w:a', 'w:b', 'v:walk'] },
  { id: 'l:king', aliases: ['w:k'] },
  { id: 'l:new', aliases: ['w:n'] },
];

beforeEach(async () => {
  await db.delete();
  setDb(new SiddurDB());
  await db.open();
});

describe('migrateLegacyProgress', () => {
  it('copies the legacy row with the largest interval, tie -> latest review', async () => {
    await db.progress.bulkPut([row('w:a', 6, 100), row('w:b', 15, 50), row('v:walk', 15, 200), row('w:k', 1, 5), row('unrelated', 9)]);
    expect(await migrateLegacyProgress(cards)).toBe(2);
    expect(await db.progress.get('l:walk')).toMatchObject({ cardId: 'l:walk', interval: 15, lastReviewed: 200 });
    expect(await db.progress.get('l:king')).toMatchObject({ interval: 1 });
    expect(await db.progress.get('l:new')).toBeUndefined();
  });
  it('never deletes legacy rows and is idempotent', async () => {
    await db.progress.bulkPut([row('w:a', 6)]);
    await migrateLegacyProgress(cards);
    expect(await migrateLegacyProgress(cards)).toBe(0);
    expect(await db.progress.count()).toBe(2);
    expect(await db.progress.get('w:a')).toBeDefined();
  });
  it('does not overwrite existing lemma progress', async () => {
    await db.progress.bulkPut([row('l:walk', 2), row('w:a', 30)]);
    expect(await migrateLegacyProgress(cards)).toBe(0);
    expect((await db.progress.get('l:walk'))?.interval).toBe(2);
  });
  it('does nothing without aliases', async () => {
    await db.progress.put(row('w:a', 6));
    expect(await migrateLegacyProgress([{ id: 'x' }])).toBe(0);
  });
});
