import { useLiveQuery } from 'dexie-react-hooks';
import type { Card } from '../data/types';
import { dayKey } from '../lib/dates';
import { applyOverride, clearOverride, type SetLevel } from '../lib/knowledge';
import { newProgress, review, type CardProgress, type Rating } from '../lib/sm2';
import { applyReview } from '../lib/streak';
import { DEFAULT_SETTINGS, db, type CustomCard, type DayStat, type Settings } from './db';

type SettingsPatch = Partial<Omit<Settings, 'tts' | 'deckModes'>> & {
  tts?: Partial<Settings['tts']>;
  deckModes?: Settings['deckModes'];
};

const merge = (stored?: Partial<Settings>): Settings => ({
  ...DEFAULT_SETTINGS,
  ...stored,
  tts: { ...DEFAULT_SETTINGS.tts, ...stored?.tts },
  deckModes: { ...stored?.deckModes },
});

export async function getSettings(): Promise<Settings> {
  return merge((await db.settings.get('prefs'))?.value);
}

export async function updateSettings(patch: SettingsPatch): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const cur = await getSettings();
    const next: Settings = {
      ...cur,
      ...patch,
      tts: { ...cur.tts, ...patch.tts },
      deckModes: { ...cur.deckModes, ...patch.deckModes },
    };
    await db.settings.put({ key: 'prefs', value: next });
    return next;
  });
}

export function useSettings(): Settings {
  return useLiveQuery(() => getSettings(), [], DEFAULT_SETTINGS);
}

export async function recordReview(cardId: string, rating: Rating, now = new Date()): Promise<CardProgress> {
  const today = dayKey(now);
  return db.transaction('rw', [db.progress, db.reviewLog, db.dailyStats, db.settings], async () => {
    const prev = await db.progress.get(cardId);
    const { override: _override, ...next } = review(prev ?? newProgress(cardId, today), rating, today, now.getTime());
    await db.progress.put(next);
    await db.reviewLog.add({ cardId, rating, ts: now.getTime(), dayKey: today });
    const { dailyGoal } = await getSettings();
    const stat = await db.dailyStats.get(today);
    const updated: DayStat = { ...applyReview(stat, today, dailyGoal), newCards: (stat?.newCards ?? 0) + (prev ? 0 : 1) };
    await db.dailyStats.put(updated);
    return next;
  });
}

export async function getProgressMap(): Promise<Map<string, CardProgress>> {
  return new Map((await db.progress.toArray()).map((p) => [p.cardId, p]));
}

/** Days that count toward the streak: goal met or excused by the user. */
export async function getKeptDays(): Promise<string[]> {
  return (await db.dailyStats.toArray()).filter((s) => s.goalMet || s.excused).map((s) => s.dayKey);
}

export async function getExcusedDays(): Promise<string[]> {
  return (await db.dailyStats.toArray()).filter((s) => s.excused).map((s) => s.dayKey);
}

export async function getTodayStat(now = new Date()): Promise<DayStat | undefined> {
  return db.dailyStats.get(dayKey(now));
}

const TABLES = ['progress', 'reviewLog', 'dailyStats', 'settings', 'customDecks', 'customCards'] as const;

export async function exportBackup() {
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[t] = await db.table(t).toArray();
  return { app: 'siddurcards', schemaVersion: 1, exportedAt: new Date().toISOString(), tables };
}

export async function importBackup(obj: unknown): Promise<void> {
  const o = obj as { app?: unknown; schemaVersion?: unknown; tables?: Record<string, unknown> } | null;
  if (!o || typeof o !== 'object' || o.app !== 'siddurcards') throw new Error('This file is not a SiddurCards backup.');
  if (o.schemaVersion !== 1) throw new Error(`Unsupported backup version: ${String(o.schemaVersion)}.`);
  const tables = o.tables;
  if (!tables || TABLES.some((t) => !Array.isArray(tables[t]))) throw new Error('Backup is missing data tables.');
  await db.transaction(
    'rw',
    TABLES.map((t) => db.table(t)),
    async () => {
      for (const t of TABLES) {
        await db.table(t).clear();
        await db.table(t).bulkPut(tables[t] as unknown[]);
      }
    },
  );
}

export async function resetProgress(): Promise<void> {
  await db.transaction('rw', [db.progress, db.reviewLog, db.dailyStats], async () => {
    await Promise.all([db.progress.clear(), db.reviewLog.clear(), db.dailyStats.clear()]);
  });
}

export async function saveCustomDeck(title: string, cards: { he: string; en: string }[]): Promise<string> {
  const id = `custom-${Date.now().toString(36)}`;
  const rows: CustomCard[] = cards.map((c, i) => ({
    id: `c:${id}:${i}`,
    type: 'phrase',
    he: c.he,
    en: c.en,
    prayer: title,
    order: i,
    deckId: id,
  }));
  await db.transaction('rw', [db.customDecks, db.customCards], async () => {
    await db.customDecks.add({ id, title, createdAt: Date.now() });
    await db.customCards.bulkAdd(rows);
  });
  return id;
}

export async function deleteCustomDeck(id: string): Promise<void> {
  await db.transaction('rw', [db.customDecks, db.customCards, db.progress], async () => {
    const ids = (await db.customCards.where('deckId').equals(id).toArray()).map((c) => c.id);
    await db.progress.bulkDelete(ids);
    await db.customCards.bulkDelete(ids);
    await db.customDecks.delete(id);
  });
}

export function toDeckCards(rows: CustomCard[]): Card[] {
  return rows
    .map((r): Card => ({ id: r.id, type: r.type, he: r.he, en: r.en, prayer: r.prayer, order: r.order, ...(r.notes ? { notes: r.notes } : {}) }))
    .sort((a, b) => a.order - b.order);
}

// ---------- My Words ----------

export const MY_WORDS_DECK = 'my-words';

const today = (now = new Date()) => dayKey(now);

export async function setKnowledge(cardId: string, lvl: SetLevel, now = new Date()): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    await db.progress.put(applyOverride(await db.progress.get(cardId), cardId, lvl, today(now), now.getTime()));
  });
}

export async function clearKnowledge(cardId: string): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    const p = await db.progress.get(cardId);
    if (p) await db.progress.put(clearOverride(p));
  });
}

export async function removeWord(cardId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    const p = (await db.progress.get(cardId)) ?? newProgress(cardId, today(now));
    await db.progress.put({ ...p, suspended: true });
  });
}

/** Puts a removed word back; a word that was never studied or added simply returns to "All words". */
export async function restoreWord(cardId: string): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    const p = await db.progress.get(cardId);
    if (!p) return;
    const { suspended: _suspended, ...rest } = p;
    if (rest.lastReviewed === null && !rest.added && !rest.override) await db.progress.delete(cardId);
    else await db.progress.put(rest);
  });
}

export async function addWord(cardId: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    const p = (await db.progress.get(cardId)) ?? newProgress(cardId, today(now));
    const { suspended: _suspended, ...rest } = p;
    await db.progress.put({ ...rest, added: true });
  });
}

export async function addCustomWord(word: { he: string; en: string; notes?: string }, now = new Date()): Promise<string> {
  const he = word.he.trim();
  const en = word.en.trim();
  if (!/[א-ת]/.test(he)) throw new Error('Enter the Hebrew word (with Hebrew letters).');
  if (!en) throw new Error('Enter the English meaning.');
  const notes = word.notes?.trim();
  return db.transaction('rw', [db.customDecks, db.customCards, db.progress], async () => {
    if (!(await db.customDecks.get(MY_WORDS_DECK))) await db.customDecks.add({ id: MY_WORDS_DECK, title: 'My Words', createdAt: now.getTime() });
    const existing = await db.customCards.where('deckId').equals(MY_WORDS_DECK).toArray();
    const id = `c:${MY_WORDS_DECK}:${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const order = existing.reduce((m, c) => Math.max(m, c.order + 1), 0);
    await db.customCards.add({ id, type: 'vocab', he, en, prayer: 'My Words', order, deckId: MY_WORDS_DECK, ...(notes ? { notes } : {}) });
    await db.progress.put({ ...newProgress(id, today(now)), added: true });
    return id;
  });
}

export async function deleteCustomWord(cardId: string): Promise<void> {
  await db.transaction('rw', [db.customDecks, db.customCards, db.progress], async () => {
    const card = await db.customCards.get(cardId);
    await db.customCards.delete(cardId);
    await db.progress.delete(cardId);
    if (card && !(await db.customCards.where('deckId').equals(card.deckId).count())) await db.customDecks.delete(card.deckId);
  });
}

/** Marks a past day as kept (or removes the mark). Today and future days are not allowed. */
export async function setDayExcused(day: string, excused: boolean, now = new Date()): Promise<void> {
  if (day >= today(now)) throw new Error('Only past days can be excused.');
  await db.transaction('rw', db.dailyStats, async () => {
    const stat = (await db.dailyStats.get(day)) ?? { dayKey: day, reviews: 0, goalMet: false };
    if (!excused && !stat.reviews && !stat.goalMet) await db.dailyStats.delete(day);
    else await db.dailyStats.put({ ...stat, excused });
  });
}
