import type { Card } from '../data/types';
import type { CardProgress } from '../lib/sm2';
import { db } from './db';

const better = (a: CardProgress, b: CardProgress) =>
  a.interval !== b.interval ? a.interval > b.interval : (a.lastReviewed ?? 0) > (b.lastReviewed ?? 0);

/**
 * Copies legacy per-form progress onto the lemma cards that replaced them. For each lemma with no progress yet,
 * the legacy row with the largest interval wins (tie: most recently reviewed). Legacy rows are kept; idempotent.
 * Returns the number of rows created.
 */
export async function migrateLegacyProgress(cards: Pick<Card, 'id' | 'aliases'>[]): Promise<number> {
  const current = new Set(cards.map((c) => c.id));
  const aliasToLemma = new Map<string, string>();
  for (const c of cards) for (const a of c.aliases ?? []) if (!current.has(a) && !aliasToLemma.has(a)) aliasToLemma.set(a, c.id);
  if (!aliasToLemma.size) return 0;

  return db.transaction('rw', db.progress, async () => {
    const rows = await db.progress.toArray();
    const have = new Set(rows.map((r) => r.cardId));
    const best = new Map<string, CardProgress>();
    for (const r of rows) {
      const lemma = aliasToLemma.get(r.cardId);
      if (!lemma || have.has(lemma)) continue;
      const prev = best.get(lemma);
      if (!prev || better(r, prev)) best.set(lemma, r);
    }
    await db.progress.bulkPut([...best].map(([cardId, r]) => ({ ...r, cardId })));
    return best.size;
  });
}
