import type { DayKey } from './dates';
import type { QueueCard } from './queue';

export type DeckMode = 'phrase' | 'vocab' | 'both';

export interface Counts {
  due: number;
  fresh: number;
  total: number;
}

export const inMode = (c: { type: 'phrase' | 'vocab' }, mode: DeckMode) => mode === 'both' || c.type === mode;

export function countCards(cards: QueueCard[], progress: Map<string, { due: DayKey }>, today: DayKey): Counts {
  let due = 0;
  let fresh = 0;
  for (const c of cards) {
    const p = progress.get(c.id);
    if (!p) fresh++;
    else if (p.due <= today) due++;
  }
  return { due, fresh, total: cards.length };
}

/** Cards a normal session would contain given the remaining new-card allowance. */
export const studyCount = (c: Counts, newLeft: number) => c.due + Math.min(c.fresh, Math.max(0, newLeft));

export function formatInterval(days: number): string {
  if (days <= 0) return 'now';
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)} mo`;
  return `${(Math.round((days / 365) * 10) / 10).toString()}y`;
}
