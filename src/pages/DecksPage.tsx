import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Loading, Panel } from '../components/Controls';
import { StreakHero } from '../components/StreakHero';
import { collectCards } from '../data';
import { useSettings } from '../db/repo';
import { useCatalog, useNewLeft, useProgress, useStudyAll } from '../hooks';
import { countCards, deckMode, inMode, studyCount } from '../lib/counts';
import { dayKey } from '../lib/dates';

export default function DecksPage() {
  const cat = useCatalog();
  const progress = useProgress();
  const settings = useSettings();
  const newLeft = useNewLeft();
  const study = useStudyAll();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const today = dayKey();

  const stats = useMemo(() => {
    const m = new Map<string, ReturnType<typeof countCards>>();
    if (cat)
      for (const d of cat.decks.values()) {
        const mode = deckMode(d.cards, settings.deckModes[d.id]);
        m.set(d.id, countCards(collectCards(cat, [d]).filter((c) => inMode(c, mode)), progress, today));
      }
    return m;
  }, [cat, progress, settings.deckModes, today]);

  if (!cat) return <Loading />;
  return (
    <div className="space-y-4">
      <h1 className="sr-only">SiddurCards</h1>
      <StreakHero />
      <Link
        to="/study"
        className="flex min-h-14 items-center justify-center rounded-xl bg-gold text-lg font-semibold text-navy shadow-sm active:opacity-80"
      >
        Study all due ({study?.count ?? 0})
      </Link>

      {cat.services.map((s, i) => {
        const expanded = open[s.id] ?? i === 0;
        return (
          <Panel key={s.id} className="!p-0">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen({ ...open, [s.id]: !expanded })}
              className="flex min-h-14 w-full items-center justify-between px-4 text-left text-lg font-semibold text-navy"
            >
              {s.title}
              <span className="text-gray-400">{expanded ? '▾' : '▸'}</span>
            </button>
            {expanded && (
              <ul className="divide-y divide-navy/10 border-t border-navy/10">
                {s.decks.map((d) => {
                  const c = stats.get(d.id);
                  return (
                    <li key={d.id}>
                      <Link to={`/deck/${d.id}`} className="flex min-h-14 items-center justify-between gap-2 px-4 py-2 active:bg-navy/5">
                        <div className="min-w-0">
                          <div className="font-medium">{d.title}</div>
                          <div className="text-xs text-gray-500">{d.prayers.length} {d.prayers.length === 1 ? 'prayer' : 'prayers'}</div>
                        </div>
                        <div className="flex shrink-0 flex-wrap justify-end gap-1">
                          {c && c.due > 0 && <Badge tone="gold">{c.due} due</Badge>}
                          {c && c.fresh > 0 && <Badge>{c.fresh} new</Badge>}
                          {c && c.due === 0 && c.fresh === 0 && <Badge tone="gray">done</Badge>}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        );
      })}

      {!cat.services.some((s) => s.id === 'custom') && (
        <Panel>
          <div className="font-semibold text-navy">My Decks</div>
          <p className="mt-1 text-sm text-gray-600">
            Import your own Quizlet cards in{' '}
            <Link to="/settings" className="font-medium text-navy underline">
              Settings
            </Link>
            .
          </p>
        </Panel>
      )}
      <p className="text-center text-xs text-gray-400">{studyCount(study?.counts ?? { due: 0, fresh: 0, total: 0 }, newLeft)} cards ready today</p>
    </div>
  );
}
