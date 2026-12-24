import { addDays, type DayKey, parseDayKey, diffDays } from './dates';

export interface DailyStat {
  dayKey: DayKey;
  reviews: number;
  goalMet: boolean;
}

export function applyReview(stat: DailyStat | undefined, day: DayKey, goal: number): DailyStat {
  const reviews = (stat?.reviews ?? 0) + 1;
  return { dayKey: day, reviews, goalMet: (stat?.goalMet ?? false) || reviews >= goal };
}

export function currentStreak(metDays: Iterable<DayKey>, today: DayKey): number {
  const set = new Set(metDays);
  let day = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(metDays: Iterable<DayKey>): number {
  const days = [...new Set(metDays)].sort();
  let best = 0;
  let run = 0;
  let prev: DayKey | null = null;
  for (const d of days) {
    run = prev !== null && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function last7(metDays: Iterable<DayKey>, today: DayKey) {
  const set = new Set(metDays);
  const out: { dayKey: DayKey; met: boolean; isToday: boolean; weekday: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const k = addDays(today, -i);
    out.push({ dayKey: k, met: set.has(k), isToday: i === 0, weekday: WEEKDAYS[parseDayKey(k).getDay()] });
  }
  return out;
}
