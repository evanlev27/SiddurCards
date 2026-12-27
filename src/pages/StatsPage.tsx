import { useLiveQuery } from 'dexie-react-hooks';
import { Loading, Panel } from '../components/Controls';
import { dayLabel, StreakHero } from '../components/StreakHero';
import { db } from '../db/db';
import { useCatalog, useProgress, useStreak } from '../hooks';
import { addDays, dayKey } from '../lib/dates';
import { lastDays } from '../lib/streak';

export default function StatsPage() {
  const cat = useCatalog();
  const progress = useProgress();
  const stats = useLiveQuery(() => db.dailyStats.toArray(), []);
  const reviewCount = useLiveQuery(() => db.reviewLog.count(), [], 0);
  const { kept, opts } = useStreak();
  if (!cat || !stats) return <Loading />;

  const today = dayKey();
  const tomorrow = addDays(today, 1);
  const byDay = new Map(stats.map((s) => [s.dayKey, s]));
  const month = lastDays(kept, today, 30, opts);
  const ids = cat.allIds();
  const rows = [...progress.values()].filter((p) => ids.has(p.cardId) && !p.suspended);
  const tiles: [string, number][] = [
    ['Reviews all-time', reviewCount],
    ['Cards seen', rows.filter((p) => p.lastReviewed !== null).length],
    ['Mature (21d+)', rows.filter((p) => p.interval >= 21).length],
    ['Due today', rows.filter((p) => p.due <= today).length],
    ['Due tomorrow', rows.filter((p) => p.due === tomorrow).length],
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Stats</h1>
      <StreakHero />
      <Panel>
        <h2 className="mb-2 font-semibold text-navy">Last 30 days</h2>
        <div className="grid grid-cols-10 gap-1.5" data-testid="month-grid">
          {month.map((d) => {
            const reviews = byDay.get(d.dayKey)?.reviews ?? 0;
            const rest = opts.restLabel?.(d.dayKey) ?? null;
            const cls = `flex aspect-square items-center justify-center rounded text-[9px] font-semibold ${
              d.state === 'met' ? 'bg-gold' : d.state === 'rest' ? 'bg-navy/10 text-navy/60' : reviews > 0 ? 'bg-gold/40' : 'bg-gray-200'
            } ${d.isToday ? 'ring-2 ring-navy' : ''}`;
            return (
              <div key={d.dayKey} data-state={d.state} aria-label={dayLabel(d, opts)} title={`${dayLabel(d, opts)} (${reviews} reviews)`} className={cls}>
                {d.state === 'rest' ? (rest === 'Shabbat' ? 'Sh' : 'YT') : ''}
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-gray-500">Gold: goal met · Sh / YT: Shabbat or Yom Tov rest day · light: reviewed · grey: none</p>
      </Panel>
      <div className="grid grid-cols-2 gap-3">
        {tiles.map(([label, n]) => (
          <Panel key={label}>
            <div className="text-3xl font-bold text-navy">{n}</div>
            <div className="text-sm text-gray-600">{label}</div>
          </Panel>
        ))}
      </div>
      <Panel>
        <h2 className="mb-3 font-semibold text-navy">Progress by service</h2>
        <ul className="space-y-3">
          {cat.services.map((s) => {
            const cards = cat.items(s.decks.map((d) => d.id));
            const seen = cards.filter((c) => progress.has(c.id)).length;
            return (
              <li key={s.id}>
                <div className="flex justify-between text-sm">
                  <span>{s.title}</span>
                  <span className="text-gray-500">
                    {seen} / {cards.length}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-200">
                  <div className="h-full rounded-full bg-navy" style={{ width: `${cards.length ? (seen / cards.length) * 100 : 0}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
