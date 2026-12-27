import type { CardProgress } from '../lib/sm2';
import { db } from './db';

const MIGRATED_KEY = 'legacyProgressMigrated';

const better = (a: CardProgress, b: CardProgress) =>
  a.interval !== b.interval ? a.interval > b.interval : (a.lastReviewed ?? 0) > (b.lastReviewed ?? 0);

/**
 * Copies legacy per-form progress onto the lemma cards that replaced them. For each lemma with no progress yet,
 * the legacy row with the largest interval wins (tie: most recently reviewed). Legacy rows are kept; idempotent.
 * Returns the number of rows created.
 */
export async function applyLegacyAliases(aliasToLemma: Record<string, string>): Promise<number> {
  return db.transaction('rw', db.progress, async () => {
    const rows = await db.progress.toArray();
    const have = new Set(rows.map((r) => r.cardId));
    const best = new Map<string, CardProgress>();
    for (const r of rows) {
      const lemma = Object.hasOwn(aliasToLemma, r.cardId) ? aliasToLemma[r.cardId] : undefined;
      if (!lemma || have.has(lemma)) continue;
      const prev = best.get(lemma);
      if (!prev || better(r, prev)) best.set(lemma, r);
    }
    await db.progress.bulkPut([...best].map(([cardId, r]) => ({ ...r, cardId })));
    return best.size;
  });
}

const isCurrentId = (id: string) => id.startsWith('l:') || id.startsWith('c:');

/** Runs the migration once, and only when old-style progress rows exist (the alias table is loaded lazily). */
export async function migrateLegacyIfNeeded(loadAliases: () => Promise<Record<string, string>> = () => import('../data/legacy-aliases.json').then((m) => m.default)): Promise<number> {
  if (await db.settings.get(MIGRATED_KEY)) return 0;
  const ids = (await db.progress.toCollection().primaryKeys()) as string[];
  if (!ids.some((id) => !isCurrentId(id))) return 0;
  const created = await applyLegacyAliases(await loadAliases());
  await db.settings.put({ key: MIGRATED_KEY, value: true });
  return created;
}
