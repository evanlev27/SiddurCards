import { useMemo, useState } from 'react';
import { Loading, Panel, Segmented } from '../components/Controls';
import { HebrewText } from '../components/HebrewText';
import { LevelDots, WordSheet, type WordEntry } from '../components/WordSheet';
import { addCustomWord, MY_WORDS_DECK, useSettings } from '../db/repo';
import { lemmaCard } from '../data/hydrate';
import { manifest } from '../data';
import { useCatalog, useLemmas, useProgress } from '../hooks';
import { dayKey, diffDays } from '../lib/dates';
import { isHebrew, stripNiqqud } from '../lib/hebrew';
import { LEVEL_LABELS, level } from '../lib/knowledge';
import type { CardProgress } from '../lib/sm2';

type Tab = 'mine' | 'all' | 'removed';
type Sort = 'freq' | 'az' | 'due' | 'level';
const PAGE = 100;

let decksByLemma: string[][] | null = null;
/** For each lemma index, the titles of the decks it appears in (from the manifest alone). */
function lemmaDecks(): string[][] {
  if (!decksByLemma) {
    decksByLemma = manifest.lemmaIds.map(() => []);
    for (const s of manifest.services) for (const d of s.decks) for (const i of manifest.deckLemmas[d.id]) decksByLemma[i].push(d.title);
  }
  return decksByLemma;
}

const inMyList = (p?: CardProgress) => !!p && !p.suspended && (p.lastReviewed !== null || !!p.override || !!p.added);

function dueText(p: CardProgress | undefined, today: string): string {
  if (!p) return 'new';
  if (p.suspended) return 'removed';
  const d = diffDays(today, p.due);
  return d <= 0 ? 'due today' : `in ${d} day${d === 1 ? '' : 's'}`;
}

const inputCls = 'min-h-11 w-full rounded-lg border border-navy/30 bg-white px-3 text-base';

function AddWord({ onAdded }: { onAdded: () => void }) {
  const [he, setHe] = useState('');
  const [en, setEn] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const save = async () => {
    try {
      await addCustomWord({ he, en, notes });
      setHe('');
      setEn('');
      setNotes('');
      setError('');
      onAdded();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Panel className="space-y-2">
      <h2 className="font-semibold text-navy">Add a word</h2>
      <input
        data-testid="add-he"
        aria-label="Hebrew word"
        placeholder="Hebrew"
        lang="he"
        dir="rtl"
        value={he}
        onChange={(e) => setHe(e.target.value)}
        className={`${inputCls} font-hebrew text-xl`}
      />
      <input data-testid="add-en" aria-label="English meaning" placeholder="English meaning" value={en} onChange={(e) => setEn(e.target.value)} className={inputCls} />
      <input data-testid="add-notes" aria-label="Notes (optional)" placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button type="button" data-testid="add-save" onClick={() => void save()} className="min-h-11 w-full rounded-lg bg-navy font-medium text-white active:opacity-80">
        Add word
      </button>
    </Panel>
  );
}

export default function WordsPage() {
  const cat = useCatalog();
  const progress = useProgress();
  const settings = useSettings();
  const [tab, setTab] = useState<Tab>('mine');
  const [query, setQuery] = useState('');
  const [levels, setLevels] = useState<number[]>([]);
  const [sort, setSort] = useState<Sort>('freq');
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState({ key: '', n: PAGE });
  const today = dayKey();

  const lemmas = useLemmas();
  const words = useMemo(() => {
    if (!cat || !lemmas) return [];
    const decksOf = lemmaDecks();
    const out: WordEntry[] = lemmas.map((_, i) => ({ card: lemmaCard(i, lemmas, manifest.lemmaIds), decks: decksOf[i], custom: false }));
    for (const card of cat.customCards.get(MY_WORDS_DECK) ?? []) out.push({ card, decks: [], custom: true });
    return out;
  }, [cat, lemmas]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const heQuery = isHebrew(q) ? stripNiqqud(q) : '';
    const enQuery = q.toLowerCase();
    const list = words.filter(({ card }) => {
      const p = progress.get(card.id);
      if (tab === 'mine' ? !inMyList(p) : tab === 'removed' ? !p?.suspended : false) return false;
      if (levels.length && !levels.includes(level(p))) return false;
      if (!q) return true;
      if (heQuery) return [card.he, ...(card.forms ?? [])].some((h) => stripNiqqud(h).includes(heQuery));
      return card.en.toLowerCase().includes(enQuery);
    });
    const az = (a: WordEntry, b: WordEntry) => stripNiqqud(a.card.he).localeCompare(stripNiqqud(b.card.he), 'he');
    const freq = (a: WordEntry, b: WordEntry) => (b.card.freq ?? 0) - (a.card.freq ?? 0) || az(a, b);
    const lv = (w: WordEntry) => level(progress.get(w.card.id));
    const due = (w: WordEntry) => progress.get(w.card.id)?.due ?? '9999';
    return list.sort(
      sort === 'az' ? az : sort === 'due' ? (a, b) => due(a).localeCompare(due(b)) || freq(a, b) : sort === 'level' ? (a, b) => lv(a) - lv(b) || freq(a, b) : freq,
    );
  }, [words, progress, tab, query, levels, sort]);

  if (!cat || !lemmas) return <Loading />;

  const key = `${tab}|${query}|${levels.join()}|${sort}`;
  const shown = limit.key === key ? limit.n : PAGE;
  const selWord = selected ? words.find((w) => w.card.id === selected) : undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-navy">Words</h1>
        <button
          type="button"
          data-testid="add-word-toggle"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
          className="min-h-11 rounded-lg border border-navy/30 px-3 text-sm font-medium text-navy active:bg-navy/5"
        >
          + Add word
        </button>
      </div>

      {adding && (
        <AddWord
          onAdded={() => {
            setAdding(false);
            setTab('mine');
            setQuery('');
          }}
        />
      )}

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        className="w-full [&>button]:flex-1"
        options={[
          { value: 'mine', label: 'My list', testId: 'tab-mine' },
          { value: 'all', label: 'All words', testId: 'tab-all' },
          { value: 'removed', label: 'Removed', testId: 'tab-removed' },
        ]}
      />

      <input
        type="search"
        data-testid="word-search"
        aria-label="Search words"
        placeholder="Search Hebrew or English"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={inputCls}
      />

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Level filter">
        {LEVEL_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={levels.includes(i)}
            onClick={() => setLevels(levels.includes(i) ? levels.filter((x) => x !== i) : [...levels, i])}
            className={`min-h-10 shrink-0 rounded-full border px-3 text-sm ${levels.includes(i) ? 'border-navy bg-navy text-white' : 'border-navy/30 bg-white text-navy'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 text-sm text-gray-600">
        <span data-testid="word-count">{filtered.length} words</span>
        <label className="flex items-center gap-1">
          Sort
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="min-h-10 rounded-lg border border-navy/30 bg-white px-2">
            <option value="freq">Siddur frequency</option>
            <option value="az">Hebrew A–Z</option>
            <option value="due">Due soonest</option>
            <option value="level">Level</option>
          </select>
        </label>
      </div>

      <ul className="space-y-2">
        {filtered.slice(0, shown).map(({ card }) => {
          const p = progress.get(card.id);
          const lvl = level(p);
          return (
            <li key={card.id}>
              <button
                type="button"
                data-testid="word-row"
                data-card-id={card.id}
                onClick={() => setSelected(card.id)}
                className="flex w-full items-start justify-between gap-3 rounded-xl border border-navy/10 bg-white p-3 text-left active:bg-navy/5"
              >
                <div className="min-w-0">
                  <HebrewText text={card.he} showNiqqud={settings.showNiqqud} className="text-xl" />
                  <p className="text-sm text-gray-700 [overflow-wrap:anywhere]">{card.en}</p>
                  {card.partOfSpeech && <p className="text-xs text-gray-400">{card.partOfSpeech}</p>}
                </div>
                <div className="shrink-0 space-y-1 text-right text-xs text-gray-600">
                  <div className="flex items-center justify-end gap-1.5">
                    <LevelDots lvl={lvl} />
                    <span data-testid="row-level">{LEVEL_LABELS[lvl]}</span>
                  </div>
                  {p?.override && <div className="text-amber-800">set by you</div>}
                  <div>{dueText(p, today)}</div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {filtered.length === 0 && <p className="py-6 text-center text-sm text-gray-500">{tab === 'mine' ? 'Nothing here yet. Study some cards, or add words from All words.' : 'No words match.'}</p>}
      {filtered.length > shown && (
        <button
          type="button"
          data-testid="show-more"
          onClick={() => setLimit({ key, n: shown + PAGE })}
          className="min-h-12 w-full rounded-xl border border-navy/30 font-medium text-navy"
        >
          Show more ({filtered.length - shown} left)
        </button>
      )}

      {selWord && (
        <WordSheet word={selWord} progress={progress.get(selWord.card.id)} inList={inMyList(progress.get(selWord.card.id))} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
