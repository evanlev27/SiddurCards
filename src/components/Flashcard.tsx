import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { StudyCard } from '../data';
import type { Settings } from '../db/db';
import { speak, speakOpts } from '../lib/tts';
import { wordKey } from '../lib/words';
import type { Rating } from '../lib/sm2';
import { useAudioIndex } from '../hooks';
import { HebrewContext, HebrewText, MixedText } from './HebrewText';

interface Props {
  card: StudyCard;
  flipped: boolean;
  settings: Settings;
  voices: { he: boolean; en: boolean };
  onFlip: () => void;
  onRate: (r: Rating) => void;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const heSize = (n: number) => (n <= 4 ? 'text-5xl' : n <= 12 ? 'text-3xl' : 'text-2xl');
const enSize = (n: number) => (n <= 4 ? 'text-3xl' : n <= 12 ? 'text-2xl' : 'text-xl');

function Speaker({ lang, text, settings, enabled, clip }: { lang: 'he' | 'en'; text: string; settings: Settings; enabled: boolean; clip?: string }) {
  const { tts } = settings;
  return (
    <button
      type="button"
      data-testid={`speak-${lang}`}
      disabled={!enabled}
      title={enabled ? `Speak ${lang === 'he' ? 'Hebrew' : 'English'}` : `No ${lang === 'he' ? 'Hebrew' : 'English'} voice available`}
      aria-label={`Speak ${lang === 'he' ? 'Hebrew' : 'English'}`}
      onClick={() => speak(text, lang, speakOpts(tts, lang, clip))}
      className="mx-auto mt-1 flex min-h-10 items-center gap-1 rounded-full border border-navy/20 px-3 text-xs font-semibold text-navy disabled:opacity-30"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9z" />
        <path d="M16 9a4 4 0 0 1 0 6" />
      </svg>
      {lang.toUpperCase()}
    </button>
  );
}

export function Flashcard({ card, flipped, settings, voices, onFlip, onRate }: Props) {
  const heFirst = settings.direction === 'he-en';
  const clips = useAudioIndex()?.[card.id];
  const canSpeak = (lang: 'he' | 'en') => (settings.tts.source === 'recorded' && !!clips?.[lang]) || voices[lang];
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) setScrollable(el.scrollHeight > el.clientHeight + 1);
  }, [card.id, flipped, settings.direction, settings.showNiqqud]);

  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    start.current = { x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    if (!start.current || !flipped) return;
    const mx = e.clientX - start.current.x;
    const my = e.clientY - start.current.y;
    if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my)) setDx(mx);
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDx(0);
    if (!s) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (Math.abs(mx) < 10 && Math.abs(my) < 10) onFlip();
    else if (!flipped && my <= -50 && Math.abs(my) > Math.abs(mx) && !scrollable) onFlip();
    else if (flipped && Math.abs(mx) >= 80 && Math.abs(mx) > Math.abs(my)) onRate(mx > 0 ? 'good' : 'again');
  };
  const cancel = () => {
    start.current = null;
    setDx(0);
  };

  const he = (cls = '') => (
    <div className="text-center">
      <HebrewText text={card.he} showNiqqud={settings.showNiqqud} className={`${heSize(words(card.he))} text-center ${cls}`} />
      <Speaker lang="he" text={card.he} settings={settings} enabled={canSpeak('he')} clip={clips?.he} />
    </div>
  );
  const en = (cls = '') => (
    <div className="text-center">
      <p lang="en" className={`${enSize(words(card.en))} [overflow-wrap:anywhere] ${cls}`}>
        {card.en}
      </p>
      <Speaker lang="en" text={card.en} settings={settings} enabled={canSpeak('en')} clip={clips?.en} />
    </div>
  );

  return (
    <div
      data-testid="card-face"
      data-card-id={card.id}
      data-flipped={flipped}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      style={{ transform: dx ? `translateX(${dx / 3}px) rotate(${dx / 40}deg)` : undefined, touchAction: scrollable ? 'pan-y' : 'none' }}
      className="flex min-h-0 flex-1 select-none flex-col rounded-3xl border border-navy/10 bg-white shadow-md"
    >
      <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3 text-xs text-gray-500">
        <span className="rounded-full bg-navy/10 px-2 py-0.5 font-medium text-navy">{card.prayer}</span>
        <span className="truncate">{card.deckTitle}</span>
        {card.type === 'vocab' && <span className="rounded-full bg-gold/20 px-2 py-0.5 font-medium text-amber-800">word</span>}
      </div>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3">
        <div className="m-auto w-full space-y-4">
          {heFirst ? he() : en()}
          {flipped && (
            <>
              <hr className="border-navy/10" />
              {heFirst ? en('text-gray-800') : he()}
              {card.type === 'vocab' && (card.root || card.partOfSpeech || card.notes) && (
                <dl className="space-y-1 rounded-xl bg-parchment p-3 text-sm">
                  {card.root && (
                    <div className="flex items-center gap-2">
                      <dt className="text-gray-500">Root</dt>
                      <dd>
                        <HebrewText text={card.root} showNiqqud={settings.showNiqqud} as="span" tight className="text-lg" />
                      </dd>
                    </div>
                  )}
                  {card.partOfSpeech && (
                    <div className="flex gap-2">
                      <dt className="text-gray-500">Type</dt>
                      <dd>{card.partOfSpeech}</dd>
                    </div>
                  )}
                  {card.notes && (
                    <p className="text-gray-700">
                      <MixedText text={card.notes} showNiqqud={settings.showNiqqud} />
                    </p>
                  )}
                </dl>
              )}
              {card.type === 'vocab' && card.forms?.some((f) => wordKey(f) !== wordKey(card.he)) && (
                <div data-testid="forms-block">
                  <div className="mb-1 text-xs font-medium text-gray-500">Forms in this deck</div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {card.forms.map((f) => (
                      <HebrewText key={f} as="span" tight text={f} showNiqqud={settings.showNiqqud} className="rounded-full bg-parchment px-3 text-xl" />
                    ))}
                  </div>
                </div>
              )}
              {card.type === 'vocab' && card.ctx && (
                <div data-testid="ctx-block" className="rounded-xl bg-parchment p-3">
                  <div className="mb-1 text-xs font-medium text-gray-500">In context · {card.prayer}</div>
                  <HebrewContext before={card.ctx.before} word={card.ctx.word ?? card.he} after={card.ctx.after} showNiqqud={settings.showNiqqud} className="text-xl" />
                  {card.ctx.en && <p lang="en" className="mt-1 text-xs text-gray-500">{card.ctx.en}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
