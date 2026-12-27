import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SiddurDB, db, setDb } from './db';
import { applyLegacyAliases, migrateLegacyIfNeeded } from './migrate';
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

const aliases = { 'w:a': 'l:walk', 'w:b': 'l:walk', 'v:walk': 'l:walk', 'w:k': 'l:king', 'w:n': 'l:new' };

beforeEach(async () => {
  await db.delete();
  setDb(new SiddurDB());
  await db.open();
});

describe('applyLegacyAliases', () => {
  it('copies the legacy row with the largest interval, tie -> latest review', async () => {
    await db.progress.bulkPut([row('w:a', 6, 100), row('w:b', 15, 50), row('v:walk', 15, 200), row('w:k', 1, 5), row('unrelated', 9)]);
    expect(await applyLegacyAliases(aliases)).toBe(2);
    expect(await db.progress.get('l:walk')).toMatchObject({ cardId: 'l:walk', interval: 15, lastReviewed: 200 });
    expect(await db.progress.get('l:king')).toMatchObject({ interval: 1 });
    expect(await db.progress.get('l:new')).toBeUndefined();
  });
  it('never deletes legacy rows and is idempotent', async () => {
    await db.progress.bulkPut([row('w:a', 6)]);
    await applyLegacyAliases(aliases);
    expect(await applyLegacyAliases(aliases)).toBe(0);
    expect(await db.progress.count()).toBe(2);
    expect(await db.progress.get('w:a')).toBeDefined();
  });
  it('does not overwrite existing lemma progress', async () => {
    await db.progress.bulkPut([row('l:walk', 2), row('w:a', 30)]);
    expect(await applyLegacyAliases(aliases)).toBe(0);
    expect((await db.progress.get('l:walk'))?.interval).toBe(2);
  });
  it('ignores prototype keys', async () => {
    await db.progress.put(row('constructor', 5));
    expect(await applyLegacyAliases(aliases)).toBe(0);
  });
});

describe('migrateLegacyIfNeeded', () => {
  it('does not load the alias table when there is no legacy progress', async () => {
    await db.progress.bulkPut([row('l:walk', 3), row('c:my-words:x', 1)]);
    const load = vi.fn(async () => aliases);
    expect(await migrateLegacyIfNeeded(load)).toBe(0);
    expect(load).not.toHaveBeenCalled();
  });
  it('loads the alias table lazily, migrates once, and remembers it', async () => {
    await db.progress.bulkPut([row('w:a', 6, 1), row('l:other', 2)]);
    const load = vi.fn(async () => aliases);
    expect(await migrateLegacyIfNeeded(load)).toBe(1);
    expect((await db.progress.get('l:walk'))?.interval).toBe(6);
    expect(await migrateLegacyIfNeeded(load)).toBe(0);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
