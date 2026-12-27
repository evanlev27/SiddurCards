import { addDays, type DayKey } from './dates';
import type { CardProgress } from './sm2';

export type Level = 0 | 1 | 2 | 3 | 4;
export type SetLevel = 1 | 2 | 3 | 4;

export const LEVEL_LABELS = ['New', 'Learning', 'Familiar', 'Known', 'Mastered'] as const;

export function autoLevel(p?: CardProgress): Level {
  if (!p || p.lastReviewed === null) return 0;
  if (p.interval < 3) return 1;
  if (p.interval < 14) return 2;
  if (p.interval < 60) return 3;
  return 4;
}

export const level = (p?: CardProgress): Level => p?.override ?? autoLevel(p);

export const levelLabel = (p?: CardProgress): string => LEVEL_LABELS[level(p)];

/** interval (days), repetitions */
const SCHEDULE: Record<SetLevel, [number, number]> = { 1: [1, 1], 2: [7, 2], 3: [21, 3], 4: [90, 4] };

/** Sets the schedule for a user-chosen level; the next real review takes over again. */
export function applyOverride(p: CardProgress | undefined, cardId: string, lvl: SetLevel, today: DayKey, now = Date.now()): CardProgress {
  const [interval, repetitions] = SCHEDULE[lvl];
  const base: CardProgress = p ?? { cardId, easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, due: today, lastReviewed: null };
  return {
    ...base,
    interval,
    repetitions,
    due: lvl === 1 ? today : addDays(today, interval),
    lastReviewed: now,
    override: lvl,
  };
}

export function clearOverride(p: CardProgress): CardProgress {
  const { override: _override, ...rest } = p;
  return rest;
}
