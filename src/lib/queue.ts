import type { DayKey } from './dates';
import type { Rating } from './sm2';

export type QueueOrder = 'siddur' | 'shuffle';

export interface QueueCard {
  id: string;
  order: number;
  /** how often the word occurs in the siddur (higher = more common) */
  freq?: number;
}

export function selectStudyCards(
  cards: QueueCard[],
  progress: Map<string, { due: DayKey; suspended?: boolean }>,
  today: DayKey,
  opts: { newLimit: number; newOrder?: 'frequency' | 'siddur' },
): string[] {
  const eligible = [...cards].sort((a, b) => a.order - b.order);
  const picked = new Set<string>();
  const fresh: QueueCard[] = [];
  for (const c of eligible) {
    const p = progress.get(c.id);
    if (p?.suspended) continue;
    if (!p) fresh.push(c);
    else if (p.due <= today) picked.add(c.id);
  }
  // fresh is already in siddur order; a stable sort keeps that order among equally common words
  if (opts.newOrder === 'frequency') fresh.sort((a, b) => (b.freq ?? 0) - (a.freq ?? 0));
  for (const c of fresh.slice(0, Math.max(0, opts.newLimit))) picked.add(c.id);
  return eligible.filter((c) => picked.has(c.id)).map((c) => c.id);
}

export interface SessionState {
  order: QueueOrder;
  siddurIndex: Record<string, number>;
  currentId: string | null;
  pending: string[];
  completed: string[];
  reviewed: number;
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function arrange(ids: string[], order: QueueOrder, idx: Record<string, number>, rng: () => number): string[] {
  return order === 'shuffle' ? shuffled(ids, rng) : [...ids].sort((a, b) => idx[a] - idx[b]);
}

export function createSession(idsInSiddurOrder: string[], order: QueueOrder, rng: () => number = Math.random): SessionState {
  const siddurIndex: Record<string, number> = {};
  idsInSiddurOrder.forEach((id, i) => (siddurIndex[id] = i));
  const arranged = arrange(idsInSiddurOrder, order, siddurIndex, rng);
  return { order, siddurIndex, currentId: arranged[0] ?? null, pending: arranged.slice(1), completed: [], reviewed: 0 };
}

export function setOrder(s: SessionState, order: QueueOrder, rng: () => number = Math.random): SessionState {
  return { ...s, order, pending: arrange(s.pending, order, s.siddurIndex, rng), completed: [...s.completed] };
}

export function answer(s: SessionState, rating: Rating, rng: () => number = Math.random): SessionState {
  if (s.currentId === null) return s;
  const pending = [...s.pending];
  const completed = [...s.completed];
  if (rating === 'again') {
    pending.splice(Math.min(pending.length, 3 + Math.floor(rng() * 3)), 0, s.currentId);
  } else {
    completed.push(s.currentId);
  }
  const currentId = pending.shift() ?? null;
  return { ...s, reviewed: s.reviewed + 1, currentId, pending, completed };
}
