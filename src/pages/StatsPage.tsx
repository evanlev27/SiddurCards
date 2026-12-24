import { useLiveQuery } from 'dexie-react-hooks';
import { Loading, Panel } from '../components/Controls';
import { StreakHero } from '../components/StreakHero';
import { collectCards } from '../data';
import { db } from '../db/db';
import { useCatalog, useProgress } from '../hooks';
import { addDays, dayKey } from '../lib/dates';

export default function StatsPage() {
  const cat = useCatalog();
  const progress = useProgress();
  const stats = useLiveQuery(() => db.dailyStats.toArray(), []);
  const reviewCount = useLiveQuery(() => db.reviewLog.count(), [], 0);
  if (!cat || !stats) return <Loading />;

  const today = dayKey();
  const tomorrow = addDays(today, 1);
  const byDay = new Map(stats.map((s) => [s.dayKey, s]));
  const grid = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const ids = new Set(collectCards(cat, [...cat.decks.values()]).map((c) => c.id));
  const rows = [...progress.values()].filter((p) => ids.has(p.cardId));
  const tiles: [string, number][] = [
    ['Reviews all-time', reviewCount],
    ['Cards seen', rows.length],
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
          {grid.map((d) => {
            const s = byDay.get(d);
            return (
              <div
                key={d}
                title={`${d}: ${s?.reviews ?? 0} reviews`}
                data-state={s?.goalMet ? 'met' : s ? 'reviewed' : 'none'}
                className={`aspect-square rounded ${s?.goalMet ? 'bg-gold' : s ? 'bg-gold/40' : 'bg-gray-200'} ${d === today ? 'ring-2 ring-navy' : ''}`}
              />
            );
          })}
        </div>
        <p className="mt-2 text-xs text-gray-500">Gold: goal met · light: reviewed · grey: none</p>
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
            const cards = collectCards(cat, s.decks);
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
