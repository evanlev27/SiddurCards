import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Loading, Segmented } from '../components/Controls';
import { Flashcard } from '../components/Flashcard';
import { QuizCard } from '../components/QuizCard';
import { HebrewText } from '../components/HebrewText';
import { RatingBar } from '../components/RatingBar';
import { hydrateItems, loadDeck, manifest, type StudyCard } from '../data';
import { db } from '../db/db';
import { getProgressMap, getSettings, getTodayStat, recordReview, updateSettings, useSettings } from '../db/repo';
import { useAudioIndex, useCatalog, useLemmas, useStreak, useVoiceAvailability } from '../hooks';
import { dayKey } from '../lib/dates';
import { buildOptions } from '../lib/quiz';
import { answer, createSession, selectStudyCards, setOrder, type QueueOrder, type SessionState } from '../lib/queue';
import { newProgress, previewIntervals, type Rating } from '../lib/sm2';
import { speak, speakOpts } from '../lib/tts';
import { trackUsage } from '../lib/telemetry';

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const SHUFFLE_ICON = 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5';
const BOOK_ICON = 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z';
const CHECK_ICON = 'M20 6 9 17l-5-5';

const snippet = (he: string) => he.split(/\s+/).slice(0, 3).join(' ');

export default function StudyPage() {
  const { deckId } = useParams();
  const [params] = useSearchParams();
  const prayer = params.get('prayer');
  const all = params.get('all') === '1';
  const navigate = useNavigate();
  const location = useLocation();
  const cat = useCatalog();
  const settings = useLiveQuery(getSettings, []);
  const voices = useVoiceAvailability();
  const audioIdx = useAudioIndex();

  const [session, setSession] = useState<SessionState | null>(null);
  const [empty, setEmpty] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [peek, setPeek] = useState(true);
  const [intervals, setIntervals] = useState(() => previewIntervals(newProgress('x', dayKey())));
  const [busy, setBusy] = useState(false);
  const cards = useRef(new Map<string, StudyCard>());
  const started = useRef(false);
  const sessionRef = useRef<SessionState | null>(null);
  sessionRef.current = session;

  const start = useCallback(async () => {
    if (!cat || !settings) return;
    const [progress, stat] = await Promise.all([getProgressMap(), getTodayStat()]);
    const newLimit = Math.max(0, settings.newPerDay - (stat?.newCards ?? 0));
    let items = deckId ? (cat.decks.has(deckId) ? cat.items([deckId]) : []) : cat.items();
    if (deckId && prayer) {
      const inPrayer = new Set((await loadDeck(cat, deckId))?.cards.filter((c) => c.prayer === prayer).map((c) => c.id));
      items = items.filter((i) => inPrayer.has(i.id));
    }
    const ids = all ? items.filter((c) => !progress.get(c.id)?.suspended).map((c) => c.id) : selectStudyCards(items, progress, dayKey(), { newLimit, newOrder: settings.newOrder });
    const chosen = new Set(ids);
    cards.current = await hydrateItems(cat, items.filter((i) => chosen.has(i.id)));
    setFlipped(false);
    setEmpty(ids.length === 0);
    setSession(createSession(ids, settings.defaultOrder));
    if (ids.length) trackUsage({ type: 'study_start', deckId, studyStyle: settings.studyStyle }, settings.analyticsEnabled);
  }, [cat, settings, deckId, prayer, all]);

  useEffect(() => {
    if (started.current || !cat || !settings) return;
    started.current = true;
    void start();
  }, [cat, settings, start]);

  const currentId = session?.currentId ?? null;
  const card = currentId ? cards.current.get(currentId) : undefined;

  useEffect(() => {
    if (!currentId) return;
    let live = true;
    void db.progress.get(currentId).then((p) => live && setIntervals(previewIntervals(p ?? newProgress(currentId, dayKey()))));
    return () => {
      live = false;
    };
  }, [currentId]);

  const autoPlay = settings?.tts.autoPlay;
  const speakSide = useCallback(
    (side: 'he' | 'en') => {
      if (!settings || !card) return;
      speak(side === 'he' ? card.he : card.en, side, speakOpts(settings.tts, side, audioIdx?.[card.id]?.[side]));
    },
    [settings, card, audioIdx],
  );
  const frontSide = settings?.direction === 'en-he' ? 'en' : 'he';
  useEffect(() => {
    if (autoPlay && currentId) speakSide(frontSide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  const flip = useCallback(() => {
    if (!flipped && autoPlay) speakSide(frontSide === 'he' ? 'en' : 'he');
    setFlipped(!flipped);
  }, [flipped, autoPlay, speakSide, frontSide]);

  const quiz = settings?.studyStyle === 'quiz';
  const lemmas = useLemmas();
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    setPicked(null);
    setFlipped(false);
  }, [quiz]);

  const options = useMemo(() => {
    if (!quiz || !card || !lemmas || !cat) return [];
    const target = { id: card.id, he: card.he, en: card.en, pos: card.partOfSpeech, root: card.root, freq: card.freq ?? 0 };
    const custom = cat.customCards.get(card.deckId);
    const pool =
      custom && custom.length >= 4
        ? custom.map((c) => ({ id: c.id, he: c.he, en: c.en, freq: 0 }))
        : lemmas.map((l, i) => ({ id: manifest.lemmaIds[i], he: l.he, en: l.en, pos: l.pos, root: l.root, freq: l.freq }));
    return buildOptions(target, pool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, card?.id, lemmas, cat]);

  const pick = useCallback(
    async (id: string) => {
      if (!card || picked !== null || busy) return;
      setBusy(true);
      try {
        await recordReview(card.id, id === card.id ? 'good' : 'again');
        trackUsage({ type: 'quiz_answer', deckId, studyStyle: 'quiz' }, settings?.analyticsEnabled ?? false);
        setPicked(id);
      } finally {
        setBusy(false);
      }
    },
    [card, picked, busy, deckId, settings?.analyticsEnabled],
  );

  const next = useCallback(() => {
    const s = sessionRef.current;
    if (!s || !card || picked === null) return;
    setSession(answer(s, picked === card.id ? 'good' : 'again'));
    setPicked(null);
  }, [card, picked]);

  const rate = useCallback(
    async (rating: Rating) => {
      const s = sessionRef.current;
      if (!s?.currentId || busy) return;
      setBusy(true);
      try {
        await recordReview(s.currentId, rating);
        trackUsage({ type: 'review', deckId, studyStyle: 'cards' }, settings?.analyticsEnabled ?? false);
        setSession(answer(s, rating));
        setFlipped(false);
      } finally {
        setBusy(false);
      }
    },
    [busy, deckId, settings?.analyticsEnabled],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (quiz) {
        if (picked !== null && (e.code === 'Space' || e.key === 'Enter')) {
          e.preventDefault();
          next();
        } else if (picked === null && '1234'.includes(e.key) && e.key && options[Number(e.key) - 1]) void pick(options[Number(e.key) - 1].id);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        flip();
      } else if (flipped && '1234'.includes(e.key) && e.key) void rate((['again', 'hard', 'good', 'easy'] as const)[Number(e.key) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flip, flipped, rate, quiz, picked, next, pick, options]);

  const close = () => (location.key === 'default' ? navigate('/') : navigate(-1));
  const changeOrder = (order: QueueOrder) => {
    setSession((s) => (s ? setOrder(s, order) : s));
    void updateSettings({ defaultOrder: order });
  };

  if (!cat || !settings || !session) return <Loading />;

  const left = session.pending.length + (session.currentId ? 1 : 0);
  const iconBtn = 'flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-navy/30 bg-white px-2 text-sm font-medium text-navy';

  return (
    <div className="flex h-dvh flex-col gap-2 px-3 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-2 min-h-0 flex-1">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Close" onClick={close} className={iconBtn}>
            ✕
          </button>
          <div className="min-w-0 flex-1 text-sm text-gray-600">
            done <b data-testid="completed-count">{session.completed.length}</b> · left <b data-testid="left-count">{left}</b>
          </div>
          <Segmented<'cards' | 'quiz'>
            value={settings.studyStyle}
            onChange={(v) => void updateSettings({ studyStyle: v })}
            options={[
              { value: 'cards', label: 'Cards', testId: 'style-cards' },
              { value: 'quiz', label: 'Quiz', testId: 'style-quiz' },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<QueueOrder>
            value={session.order}
            onChange={changeOrder}
            options={[
              { value: 'shuffle', label: <span className="flex items-center gap-1"><Icon d={SHUFFLE_ICON} />Shuffle</span>, testId: 'order-shuffle', ariaLabel: 'Shuffle Queue' },
              { value: 'siddur', label: <span className="flex items-center gap-1"><Icon d={BOOK_ICON} />Siddur</span>, testId: 'order-siddur', ariaLabel: 'Siddur Order' },
            ]}
          />
          <button
            type="button"
            data-testid="toggle-niqqud"
            aria-pressed={settings.showNiqqud}
            aria-label="Toggle niqqud"
            onClick={() => void updateSettings({ showNiqqud: !settings.showNiqqud })}
            className={`${iconBtn} font-hebrew text-lg`}
          >
            {settings.showNiqqud ? 'אָ' : 'א'}
          </button>
          <button
            type="button"
            data-testid="toggle-direction"
            aria-label="Toggle direction"
            onClick={() => void updateSettings({ direction: settings.direction === 'he-en' ? 'en-he' : 'he-en' })}
            className={iconBtn}
          >
            {settings.direction === 'he-en' ? 'HE→EN' : 'EN→HE'}
          </button>
        </div>

        <div>
          <button type="button" onClick={() => setPeek(!peek)} aria-expanded={peek} className="text-xs font-medium text-gray-500">
            Up next {peek ? '▾' : '▸'}
          </button>
          {peek && (
            <ol className="mt-1 flex gap-1.5 overflow-x-auto" aria-label="Up next">
              {session.pending.slice(0, 5).map((id) => (
                <li key={id} data-testid="queue-item" data-card-id={id} className="shrink-0 rounded-lg border border-navy/10 bg-white px-2">
                  <HebrewText text={snippet(cards.current.get(id)?.he ?? '')} showNiqqud={settings.showNiqqud} tight className="max-w-28 truncate text-sm" />
                </li>
              ))}
              {session.pending.length === 0 && <li className="text-xs text-gray-400">Nothing queued</li>}
            </ol>
          )}
        </div>

        {card && quiz ? (
          options.length ? (
            <QuizCard key={card.id} card={card} settings={settings} options={options} picked={picked} voices={voices} clips={audioIdx?.[card.id]} onPick={(id) => void pick(id)} />
          ) : (
            <Loading />
          )
        ) : card ? (
          <Flashcard key={card.id} card={card} flipped={flipped} settings={settings} voices={voices} onFlip={flip} onRate={(r) => void rate(r)} />
        ) : (
          <Finish session={session} empty={empty} onMore={() => void start()} />
        )}
      </div>
      {card && !quiz && <RatingBar flipped={flipped} intervals={intervals} disabled={busy} onFlip={flip} onRate={(r) => void rate(r)} />}
      {card && quiz && picked !== null && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-navy/10 bg-white px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          <button type="button" data-testid="quiz-next" onClick={next} className="mx-auto block min-h-16 w-full max-w-xl rounded-xl bg-navy text-lg font-semibold text-white active:opacity-80">
            Next
          </button>
        </div>
      )}
    </div>
  );
}

function Finish({ session, empty, onMore }: { session: SessionState; empty: boolean; onMore: () => void }) {
  const stat = useLiveQuery(() => getTodayStat(), []);
  const { current } = useStreak();
  const { dailyGoal } = useSettings();
  const goalMet = stat?.goalMet ?? false;
  return (
    <div data-testid="finish" className="m-auto w-full space-y-4 rounded-3xl border border-navy/10 bg-white p-6 text-center shadow-md">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gold/20 text-navy [&_svg]:h-8 [&_svg]:w-8">
        <Icon d={CHECK_ICON} />
      </div>
      <h1 className="text-2xl font-bold text-navy">{empty ? 'Nothing due right now' : 'Session complete'}</h1>
      {!empty && (
        <p className="text-gray-700">
          Reviewed {session.reviewed} · completed {session.completed.length} cards
        </p>
      )}
      <p className="font-medium text-navy">
        {goalMet
          ? `Daily goal met — streak ${current} ${current === 1 ? 'day' : 'days'}`
          : `${Math.max(0, dailyGoal - (stat?.reviews ?? 0))} more cards today to keep your streak`}
      </p>
      <div className="grid gap-2">
        <Link to="/" className="flex min-h-14 items-center justify-center rounded-xl bg-navy text-lg font-semibold text-white">
          Back to decks
        </Link>
        <button type="button" onClick={onMore} className="min-h-12 rounded-xl border border-navy/30 font-medium text-navy">
          Study more
        </button>
      </div>
    </div>
  );
}
