import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Loading, Panel, Segmented } from '../components/Controls';
import { HebrewText } from '../components/HebrewText';
import { collectCards } from '../data';
import { updateSettings, useSettings } from '../db/repo';
import { useCatalog, useNewLeft, useProgress } from '../hooks';
import { countCards, deckMode, inMode, studyCount, type DeckMode } from '../lib/counts';
import { dayKey, diffDays } from '../lib/dates';

const PAGE = 100;

export default function DeckPage() {
  const { deckId = '' } = useParams();
  const cat = useCatalog();
  const progress = useProgress();
  const settings = useSettings();
  const newLeft = useNewLeft();
  const [prayer, setPrayer] = useState<string | null>(null);
  const today = dayKey();
  const deck = cat?.decks.get(deckId);
  const mixed = !!deck && new Set(deck.cards.map((c) => c.type)).size > 1;
  const mode: DeckMode = deck ? deckMode(deck.cards, settings.deckModes[deckId]) : 'both';
  const filterKey = `${deckId}|${prayer}|${mode}`;
  const [limit, setLimit] = useState({ key: filterKey, n: PAGE });
  const shown = limit.key === filterKey ? limit.n : PAGE;

  const cards = useMemo(
    () => (cat && deck ? collectCards(cat, [deck]).filter((c) => inMode(c, mode) && (!prayer || c.prayer === prayer)) : []),
    [cat, deck, mode, prayer],
  );

  if (!cat) return <Loading />;
  if (!deck) return <Panel>Deck not found. <Link to="/" className="text-navy underline">Back to decks</Link></Panel>;

  const counts = countCards(cards, progress, today);
  const n = studyCount(counts, newLeft);
  const q = prayer ? `?prayer=${encodeURIComponent(prayer)}` : '';
  const status = (id: string) => {
    const p = progress.get(id);
    if (!p) return <Badge>new</Badge>;
    if (p.suspended) return <Badge tone="gray">removed</Badge>;
    const d = diffDays(today, p.due);
    return d <= 0 ? <Badge tone="gold">due today</Badge> : <Badge tone="gray">due in {d}d</Badge>;
  };

  return (
    <div className="space-y-4">
      <div>
        <Link to="/" className="text-sm text-navy underline">‹ Decks</Link>
        <h1 className="mt-1 text-2xl font-bold text-navy">{deck.title}</h1>
        <div className="text-sm text-gray-500">{cat.services.find((s) => s.id === deck.serviceId)?.title}</div>
      </div>

      {mixed && (
        <Segmented<DeckMode>
          value={mode}
          onChange={(m) => void updateSettings({ deckModes: { [deckId]: m } })}
          options={[
            { value: 'phrase', label: 'Phrases' },
            { value: 'vocab', label: 'Words' },
            { value: 'both', label: 'Both' },
          ]}
        />
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Prayer filter">
        {[null, ...deck.prayers].map((p) => (
          <button
            key={p ?? 'all'}
            type="button"
            aria-pressed={prayer === p}
            onClick={() => setPrayer(p)}
            className={`min-h-10 shrink-0 rounded-full border px-3 text-sm ${prayer === p ? 'border-navy bg-navy text-white' : 'border-navy/30 bg-white text-navy'}`}
          >
            {p ?? 'All'}
          </button>
        ))}
      </div>

      <Panel>
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge tone="gold">{counts.due} due</Badge>
          <Badge>{counts.fresh} new</Badge>
          <Badge tone="gray">{counts.total} {cards.every((c) => c.type === 'vocab') ? 'words' : 'cards'}</Badge>
        </div>
        <div className="mt-3 grid gap-2">
          <Link
            to={`/study/${deckId}${q}`}
            className="flex min-h-14 items-center justify-center rounded-xl bg-navy text-lg font-semibold text-white active:opacity-80"
          >
            Study ({n})
          </Link>
          <Link
            to={`/study/${deckId}${q}${q ? '&' : '?'}all=1`}
            className="flex min-h-12 items-center justify-center rounded-xl border border-navy/30 font-medium text-navy active:bg-navy/5"
          >
            Review all {counts.total}
          </Link>
        </div>
      </Panel>

      <ul className="space-y-2">
        {cards.slice(0, shown).map((c) => (
          <li key={c.id} className="rounded-xl border border-navy/10 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <HebrewText text={c.he} showNiqqud={settings.showNiqqud} className="text-xl" />
              {c.partOfSpeech && <span className="text-xs text-gray-400">{c.partOfSpeech}</span>}
            </div>
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="min-w-0 text-sm text-gray-600 [overflow-wrap:anywhere]">
                {c.en}
                {c.freq ? <span className="ml-1 text-xs text-gray-400">×{c.freq}</span> : null}
              </p>
              {status(c.id)}
            </div>
          </li>
        ))}
      </ul>
      {cards.length > shown && (
        <button
          type="button"
          data-testid="show-more"
          onClick={() => setLimit({ key: filterKey, n: shown + PAGE })}
          className="min-h-12 w-full rounded-xl border border-navy/30 font-medium text-navy"
        >
          Show more ({cards.length - shown} left)
        </button>
      )}
    </div>
  );
}
