import { addDays, type DayKey, parseDayKey, diffDays } from './dates';
import { yomTov } from './hebcal';

export interface DailyStat {
  dayKey: DayKey;
  reviews: number;
  goalMet: boolean;
}

export function applyReview(stat: DailyStat | undefined, day: DayKey, goal: number): DailyStat {
  const reviews = (stat?.reviews ?? 0) + 1;
  return { dayKey: day, reviews, goalMet: (stat?.goalMet ?? false) || reviews >= goal };
}

export interface StreakOpts {
  /** days that neither break nor extend a streak when not kept (Shabbat, Yom Tov) */
  rest?: (d: DayKey) => boolean;
  /** name of the rest day for display ("Shabbat", "Yom Kippur", ...) */
  restLabel?: (d: DayKey) => string | null;
}

export const isSaturday = (d: DayKey): boolean => parseDayKey(d).getDay() === 6;

export interface RestSettings {
  shabbatRest: boolean;
  yomTovRest: boolean;
  israel: boolean;
}

/** Rest-day predicate and labels for the user's settings; Yom Tov wins the label when it falls on Shabbat. */
export function restRules(s: RestSettings): StreakOpts {
  const restLabel = (d: DayKey): string | null => (s.yomTovRest ? yomTov(d, s.israel) : null) ?? (s.shabbatRest && isSaturday(d) ? 'Shabbat' : null);
  return { rest: (d) => restLabel(d) !== null, restLabel };
}

export function currentStreak(kept: Iterable<DayKey>, today: DayKey, opts: StreakOpts = {}): number {
  const set = new Set(kept);
  if (!set.size) return 0;
  const rest = opts.rest ?? (() => false);
  const earliest = [...set].sort()[0];
  let day = set.has(today) || rest(today) ? today : addDays(today, -1);
  let n = 0;
  while (day >= earliest) {
    if (set.has(day)) n++;
    else if (!rest(day)) break;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(kept: Iterable<DayKey>, opts: StreakOpts = {}): number {
  const set = new Set(kept);
  if (!set.size) return 0;
  const rest = opts.rest ?? (() => false);
  const days = [...set].sort();
  const span = diffDays(days[0], days[days.length - 1]);
  let best = 0;
  let run = 0;
  for (let i = 0; i <= span; i++) {
    const d = addDays(days[0], i);
    if (set.has(d)) best = Math.max(best, ++run);
    else if (!rest(d)) run = 0;
  }
  return best;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type DayState = 'met' | 'rest' | 'missed' | 'today' | 'future';

export interface CalendarDay {
  dayKey: DayKey;
  /** the day's goal was met */
  met: boolean;
  isToday: boolean;
  weekday: string;
  state: DayState;
}

export function dayState(d: DayKey, today: DayKey, kept: Set<DayKey>, rest: (d: DayKey) => boolean): DayState {
  if (d > today) return 'future';
  if (kept.has(d)) return 'met';
  if (d === today) return 'today';
  return rest(d) ? 'rest' : 'missed';
}

/** The last `n` days, oldest first, ending today. */
export function lastDays(kept: Iterable<DayKey>, today: DayKey, n: number, opts: StreakOpts = {}): CalendarDay[] {
  const set = new Set(kept);
  const rest = opts.rest ?? (() => false);
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(today, i - (n - 1));
    return { dayKey: d, met: set.has(d), isToday: d === today, weekday: WEEKDAYS[parseDayKey(d).getDay()], state: dayState(d, today, set, rest) };
  });
}

export const last7 = (kept: Iterable<DayKey>, today: DayKey, opts: StreakOpts = {}): CalendarDay[] => lastDays(kept, today, 7, opts);
