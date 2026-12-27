import { useSettings } from '../db/repo';
import { useStreak, useTodayStat } from '../hooks';
import { last7, type CalendarDay, type DayState, type StreakOpts } from '../lib/streak';

export const dayLabel = (d: CalendarDay, opts: StreakOpts): string => {
  const base = `${d.dayKey}${d.isToday ? ' (today)' : ''}`;
  const rest = opts.restLabel?.(d.dayKey);
  if (d.state === 'met') return `${base}: goal met`;
  if (d.state === 'rest' || (rest && d.state === 'today')) return `${base}: ${rest} rest day`;
  return d.state === 'missed' ? `${base}: missed` : base;
};

const CIRCLE: Record<DayState, string> = {
  met: 'border-gold bg-gold text-navy',
  rest: 'border-white/15 bg-white/10 text-white/60',
  missed: 'border-white/30',
  today: 'border-white/30',
  future: 'border-white/10',
};

export function StreakStrip({ kept, opts, today }: { kept: string[]; opts: StreakOpts; today: string }) {
  const days = last7(kept, today, opts);
  return (
    <ol className="flex justify-between">
      {days.map((d) => {
        const rest = opts.restLabel?.(d.dayKey) ?? null;
        const cls = `flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${CIRCLE[d.state]} ${
          d.isToday ? 'ring-2 ring-white ring-offset-2 ring-offset-navy' : ''
        }`;
        return (
          <li key={d.dayKey} className="flex w-11 flex-col items-center gap-1 text-center text-[10px] leading-tight text-white/80">
            <span
              data-testid="streak-day"
              data-met={d.met}
              data-today={d.isToday}
              data-state={d.state}
              data-rest={rest ?? ''}
              aria-label={dayLabel(d, opts)}
              className={cls}
            >
              {d.state === 'met' ? '✓' : d.state === 'rest' ? '·' : ''}
            </span>
            <span data-testid="streak-day-label" className="[overflow-wrap:anywhere]">
              {rest ?? d.weekday}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function StreakHero() {
  const { kept, opts, today, current, longest } = useStreak();
  const stat = useTodayStat();
  const { dailyGoal } = useSettings();
  const reviews = stat?.reviews ?? 0;
  return (
    <section className="rounded-2xl bg-navy p-4 text-white shadow">
      <div className="flex items-end justify-between">
        <div>
          <div className="flex items-baseline gap-2">
            <span data-testid="streak-count" className="text-6xl font-bold leading-none text-gold">
              {current}
            </span>
            <span className="text-sm text-white/80">day streak</span>
          </div>
          <div data-testid="longest-streak" className="mt-1 text-sm text-white/80">
            Longest: {longest}
          </div>
        </div>
        <div className="text-right text-sm text-white/90">
          {reviews} / {dailyGoal} cards today
        </div>
      </div>
      <div className="my-3 h-2 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (reviews / dailyGoal) * 100)}%` }} />
      </div>
      <StreakStrip kept={kept} opts={opts} today={today} />
    </section>
  );
}
