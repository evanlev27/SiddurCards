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

export interface StreakOpts {
  /** days that neither break nor extend a streak when not kept (e.g. Shabbat) */
  rest?: (d: DayKey) => boolean;
  /** kept days that were excused by the user rather than earned */
  excused?: Iterable<DayKey>;
}

export const isSaturday = (d: DayKey): boolean => parseDayKey(d).getDay() === 6;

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

export type DayState = 'met' | 'excused' | 'rest' | 'missed' | 'today' | 'future';

export interface CalendarDay {
  dayKey: DayKey;
  /** the day counts toward the streak (goal met or excused) */
  met: boolean;
  isToday: boolean;
  weekday: string;
  state: DayState;
}

export function dayState(d: DayKey, today: DayKey, kept: Set<DayKey>, excused: Set<DayKey>, rest: (d: DayKey) => boolean): DayState {
  if (d > today) return 'future';
  if (excused.has(d) && kept.has(d)) return 'excused';
  if (kept.has(d)) return 'met';
  if (d === today) return 'today';
  return rest(d) ? 'rest' : 'missed';
}

/** The last `n` days, oldest first, ending today. */
export function lastDays(kept: Iterable<DayKey>, today: DayKey, n: number, opts: StreakOpts = {}): CalendarDay[] {
  const set = new Set(kept);
  const excused = new Set(opts.excused ?? []);
  const rest = opts.rest ?? (() => false);
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(today, i - (n - 1));
    return { dayKey: d, met: set.has(d), isToday: d === today, weekday: WEEKDAYS[parseDayKey(d).getDay()], state: dayState(d, today, set, excused, rest) };
  });
}

export const last7 = (kept: Iterable<DayKey>, today: DayKey, opts: StreakOpts = {}): CalendarDay[] => lastDays(kept, today, 7, opts);
