import { addDays, type DayKey } from './dates';

export type Rating = 'again' | 'hard' | 'good' | 'easy';

export interface CardProgress {
  cardId: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  lapses: number;
  due: DayKey;
  lastReviewed: number | null;
  /** removed from the user's list; never queued or counted */
  suspended?: boolean;
  /** manually added to the user's list */
  added?: boolean;
  /** knowledge level chosen by the user; cleared by the next real review */
  override?: 1 | 2 | 3 | 4;
}

const MIN_EF = 1.3;

export function newProgress(cardId: string, today: DayKey): CardProgress {
  return { cardId, easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, due: today, lastReviewed: null };
}

function intervals(p: CardProgress): { hard: number; good: number; easy: number } {
  const hardRaw = p.repetitions === 0 ? 1 : Math.max(p.interval + 1, Math.round(p.interval * 1.2));
  const goodRaw = p.repetitions === 0 ? 1 : p.repetitions === 1 ? 6 : Math.round(p.interval * p.easeFactor);
  const good = Math.max(goodRaw, hardRaw);
  const hard = hardRaw;
  const easyRaw = p.repetitions === 0 ? 4 : Math.round(good * 1.3);
  const easy = Math.max(easyRaw, good + 1);
  return { hard, good, easy };
}

export function previewIntervals(p: CardProgress): Record<Rating, number> {
  return { again: 0, ...intervals(p) };
}

export function review(p: CardProgress, rating: Rating, today: DayKey, now: number = Date.now()): CardProgress {
  const iv = previewIntervals(p);
  const interval = iv[rating];
  const efDelta = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 }[rating];
  const easeFactor = Math.max(MIN_EF, Math.round((p.easeFactor + efDelta) * 1000) / 1000);
  return {
    ...p,
    easeFactor,
    interval,
    repetitions: rating === 'again' ? 0 : p.repetitions + 1,
    lapses: rating === 'again' ? p.lapses + 1 : p.lapses,
    due: addDays(today, interval),
    lastReviewed: now,
  };
}
