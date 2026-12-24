import { useMetDays, useTodayStat } from '../hooks';
import { useSettings } from '../db/repo';
import { dayKey } from '../lib/dates';
import { currentStreak, last7, longestStreak } from '../lib/streak';

export function StreakStrip({ metDays }: { metDays: string[] }) {
  const days = last7(metDays, dayKey());
  return (
    <ol className="flex justify-between">
      {days.map((d) => (
        <li key={d.dayKey} className="flex flex-col items-center gap-1 text-xs text-white/80">
          <span
            data-testid="streak-day"
            data-met={d.met}
            data-today={d.isToday}
            className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${
              d.met ? 'border-gold bg-gold text-navy' : 'border-white/30'
            } ${d.isToday ? 'ring-2 ring-white ring-offset-2 ring-offset-navy' : ''}`}
          >
            {d.met ? '✓' : ''}
          </span>
          {d.weekday}
        </li>
      ))}
    </ol>
  );
}

export function StreakHero() {
  const metDays = useMetDays();
  const stat = useTodayStat();
  const { dailyGoal } = useSettings();
  const today = dayKey();
  const reviews = stat?.reviews ?? 0;
  return (
    <section className="rounded-2xl bg-navy p-4 text-white shadow">
      <div className="flex items-end justify-between">
        <div>
          <div className="flex items-baseline gap-2">
            <span data-testid="streak-count" className="text-6xl font-bold leading-none text-gold">
              {currentStreak(metDays, today)}
            </span>
            <span className="text-sm text-white/80">day streak</span>
          </div>
          <div data-testid="longest-streak" className="mt-1 text-sm text-white/80">
            Longest: {longestStreak(metDays)}
          </div>
        </div>
        <div className="text-right text-sm text-white/90">
          {reviews} / {dailyGoal} cards today
        </div>
      </div>
      <div className="my-3 h-2 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (reviews / dailyGoal) * 100)}%` }} />
      </div>
      <StreakStrip metDays={metDays} />
    </section>
  );
}
