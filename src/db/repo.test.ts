import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, dayKey } from '../lib/dates';
import { currentStreak } from '../lib/streak';
import { SiddurDB, db, setDb } from './db';
import {
  deleteCustomDeck,
  exportBackup,
  getKeptDays,
  getProgressMap,
  getSettings,
  getTodayStat,
  importBackup,
  recordReview,
  resetProgress,
  saveCustomDeck,
  updateSettings,
} from './repo';

const NOW = new Date(2026, 5, 10, 12, 0);
const TODAY = dayKey(NOW);

beforeEach(async () => {
  await db.delete();
  setDb(new SiddurDB());
  await db.open();
});

describe('settings', () => {
  it('drops legacy per-deck modes stored by older versions', async () => {
    await db.settings.put({ key: 'prefs', value: { dailyGoal: 4, deckModes: { x: 'vocab' } } });
    const s = await getSettings();
    expect(s.dailyGoal).toBe(4);
    expect('deckModes' in s).toBe(false);
  });
  it('merges defaults and deep-merges patches', async () => {
    expect((await getSettings()).dailyGoal).toBe(10);
    await updateSettings({ tts: { rate: 1.2 } });
    await updateSettings({ tts: { autoPlay: true }, dailyGoal: 3 });
    const s = await getSettings();
    expect(s).toMatchObject({ dailyGoal: 3, tts: { rate: 1.2, autoPlay: true, heVoiceURI: null } });
  });
});

describe('recordReview', () => {
  it('writes progress with due tomorrow for good on a new card', async () => {
    const p = await recordReview('c1', 'good', NOW);
    expect(p.due).toBe(addDays(TODAY, 1));
    expect((await getProgressMap()).get('c1')).toEqual(p);
    expect(await db.reviewLog.count()).toBe(1);
  });

  it('goal is met on the 10th review and frozen afterwards', async () => {
    for (let i = 0; i < 9; i++) await recordReview(`c${i}`, 'good', NOW);
    expect(await getTodayStat(NOW)).toMatchObject({ reviews: 9, goalMet: false });
    await recordReview('c9', 'good', NOW);
    expect(await getTodayStat(NOW)).toMatchObject({ reviews: 10, goalMet: true });
    await updateSettings({ dailyGoal: 500 });
    await recordReview('c10', 'good', NOW);
    expect(await getTodayStat(NOW)).toMatchObject({ reviews: 11, goalMet: true });
  });

  it('newCards counts only first-ever reviews', async () => {
    await recordReview('a', 'again', NOW);
    await recordReview('a', 'good', NOW);
    await recordReview('b', 'good', NOW);
    expect((await getTodayStat(NOW))?.newCards).toBe(2);
  });

  it('keeps progress and streak across a reload', async () => {
    await updateSettings({ dailyGoal: 1 });
    await recordReview('c1', 'good', NOW);
    db.close();
    setDb(new SiddurDB());
    expect((await getProgressMap()).get('c1')?.due).toBe(addDays(TODAY, 1));
    expect(currentStreak(await getKeptDays(), TODAY)).toBe(1);
  });
});

describe('backup', () => {
  it('round-trips export → reset → import', async () => {
    await updateSettings({ dailyGoal: 2 });
    await recordReview('c1', 'good', NOW);
    await recordReview('c2', 'easy', NOW);
    const deckId = await saveCustomDeck('Mine', [{ he: 'שָׁלוֹם', en: 'peace' }]);
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    await resetProgress();
    expect(await db.progress.count()).toBe(0);
    await importBackup(backup);
    expect(await db.progress.count()).toBe(2);
    expect(await db.reviewLog.count()).toBe(2);
    expect(await getKeptDays()).toEqual([TODAY]);
    expect((await getSettings()).dailyGoal).toBe(2);
    expect(await db.customCards.where('deckId').equals(deckId).count()).toBe(1);
  });

  it('rejects garbage', async () => {
    await expect(importBackup(null)).rejects.toThrow(/not a SiddurCards backup/);
    await expect(importBackup({ app: 'other' })).rejects.toThrow(/not a SiddurCards backup/);
    await expect(importBackup({ app: 'siddurcards', schemaVersion: 9, tables: {} })).rejects.toThrow(/version/);
    await expect(importBackup({ app: 'siddurcards', schemaVersion: 1, tables: { progress: [] } })).rejects.toThrow(/missing/);
  });
});

describe('custom decks', () => {
  it('saves and deletes with progress cleanup', async () => {
    const id = await saveCustomDeck('Mine', [{ he: 'א', en: 'a' }, { he: 'ב', en: 'b' }]);
    expect(id).toMatch(/^custom-/);
    const cards = await db.customCards.where('deckId').equals(id).toArray();
    expect(cards.map((c) => c.id)).toEqual([`c:${id}:0`, `c:${id}:1`]);
    await recordReview(cards[0].id, 'good', NOW);
    await deleteCustomDeck(id);
    expect(await db.customCards.count()).toBe(0);
    expect(await db.progress.count()).toBe(0);
    expect(await db.customDecks.count()).toBe(0);
  });
});
