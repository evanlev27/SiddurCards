import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Loading, Panel } from '../components/Controls';
import { StreakHero } from '../components/StreakHero';
import { useCatalog, useNewLeft, useProgress, useReviewCount, useStudyAll } from '../hooks';
import { updateSettings, useSettings } from '../db/repo';
import { backupReminder, snoozeUntil } from '../lib/backup';
import { countCards, studyCount } from '../lib/counts';
import { dayKey } from '../lib/dates';

export default function DecksPage() {
  const cat = useCatalog();
  const progress = useProgress();
  const newLeft = useNewLeft();
  const study = useStudyAll();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const today = dayKey();
  const settings = useSettings();
  const reviews = useReviewCount();
  const navigate = useNavigate();
  const reminder = backupReminder({ now: Date.now(), lastBackupAt: settings.lastBackupAt, snoozeUntil: settings.backupSnoozeUntil, totalReviews: reviews });

  const stats = useMemo(() => {
    const m = new Map<string, ReturnType<typeof countCards>>();
    if (cat) for (const d of cat.decks.values()) m.set(d.id, countCards(cat.queue(d.id), progress, today));
    return m;
  }, [cat, progress, today]);

  if (!cat) return <Loading />;
  return (
    <div className="space-y-4">
      <h1 className="sr-only">SiddurCards</h1>
      <StreakHero />
      {reminder.show && (
        <Panel className="space-y-2 border-gold/60 bg-gold/10" testId="backup-banner">
          <p className="text-sm font-medium text-navy">
            Back up your progress — last backup: {reminder.daysAgo === null ? 'never' : `${reminder.daysAgo} days ago`}
          </p>
          <div className="flex gap-2">
            <button type="button" data-testid="backup-now" onClick={() => navigate('/settings#backup')} className="min-h-11 rounded-lg bg-navy px-4 text-sm font-medium text-white active:opacity-80">
              Back up now
            </button>
            <button
              type="button"
              data-testid="backup-later"
              onClick={() => void updateSettings({ backupSnoozeUntil: snoozeUntil(Date.now()) })}
              className="min-h-11 rounded-lg border border-navy/30 px-4 text-sm font-medium text-navy active:bg-navy/5"
            >
              Later
            </button>
          </div>
        </Panel>
      )}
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
