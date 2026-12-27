import type { Card } from '../data/types';
import { addWord, clearKnowledge, deleteCustomWord, removeWord, restoreWord, setKnowledge, useSettings } from '../db/repo';
import { useAudioIndex, useVoiceAvailability } from '../hooks';
import { LEVEL_LABELS, level, type SetLevel } from '../lib/knowledge';
import type { CardProgress } from '../lib/sm2';
import { speak, speakOpts } from '../lib/tts';
import { HebrewText } from './HebrewText';

export interface WordEntry {
  card: Card;
  decks: string[];
  custom: boolean;
}

const btn = 'min-h-11 rounded-lg border border-navy/30 px-3 text-sm font-medium text-navy active:bg-navy/5 disabled:opacity-40';

export function LevelDots({ lvl }: { lvl: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i <= lvl ? 'bg-navy' : 'bg-gray-300'}`} />
      ))}
    </span>
  );
}

export function WordSheet({ word, progress, inList, onClose }: { word: WordEntry; progress?: CardProgress; inList: boolean; onClose: () => void }) {
  const settings = useSettings();
  const audio = useAudioIndex()?.[word.card.id];
  const voices = useVoiceAvailability();
  const { card } = word;
  const lvl = level(progress);
  const suspended = !!progress?.suspended;
  const canSpeak = (lang: 'he' | 'en') => (settings.tts.source === 'recorded' && !!audio?.[lang]) || voices[lang];
  const say = (lang: 'he' | 'en') => speak(lang === 'he' ? card.he : card.en, lang, speakOpts(settings.tts, lang, audio?.[lang]));

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Word details"
        data-testid="word-sheet"
        onClick={(e) => e.stopPropagation()}
        className="mx-auto max-h-[88dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <HebrewText text={card.he} showNiqqud={settings.showNiqqud} className="text-4xl" />
            <p className="text-lg [overflow-wrap:anywhere]">{card.en}</p>
            {(card.partOfSpeech || card.root) && (
              <p className="text-sm text-gray-500">
                {card.partOfSpeech}
                {card.partOfSpeech && card.root ? ' · ' : ''}
                {card.root && (
                  <>
                    root <HebrewText as="span" tight text={card.root} showNiqqud={settings.showNiqqud} className="inline" />
                  </>
                )}
              </p>
            )}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className={`${btn} shrink-0`}>
            ✕
          </button>
        </div>

        <div className="flex gap-2">
          <button type="button" className={btn} disabled={!canSpeak('he')} onClick={() => say('he')} data-testid="sheet-speak-he">
            Speak Hebrew
          </button>
          <button type="button" className={btn} disabled={!canSpeak('en')} onClick={() => say('en')}>
            Speak English
          </button>
        </div>

        {card.forms && card.forms.length > 0 && (
          <div>
            <div className="mb-1 text-xs font-medium text-gray-500">Forms</div>
            <div className="flex flex-wrap gap-1.5">
              {card.forms.map((f) => (
                <HebrewText key={f} as="span" tight text={f} showNiqqud={settings.showNiqqud} className="rounded-full bg-parchment px-3 text-lg" />
              ))}
            </div>
          </div>
        )}

        {word.decks.length > 0 && (
          <p className="text-sm text-gray-600">
            <span className="font-medium">In decks:</span> {word.decks.join(' · ')}
          </p>
        )}
        {card.notes && <p className="text-sm text-gray-600">{card.notes}</p>}

        <div className="space-y-2 rounded-xl bg-parchment p-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            Knowledge: <LevelDots lvl={lvl} /> <span data-testid="sheet-level">{LEVEL_LABELS[lvl]}</span>
            {progress?.override && <span className="rounded-full bg-gold/25 px-2 text-xs text-amber-800">set by you</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([1, 2, 3, 4] as SetLevel[]).map((l) => (
              <button
                key={l}
                type="button"
                data-testid={`level-${l}`}
                aria-pressed={progress?.override === l}
                onClick={() => void setKnowledge(card.id, l)}
                className={`${btn} ${progress?.override === l ? '!bg-navy !text-white' : ''}`}
              >
                {LEVEL_LABELS[l]}
              </button>
            ))}
          </div>
          <button type="button" className={`${btn} w-full`} disabled={!progress?.override} onClick={() => void clearKnowledge(card.id)}>
            Use spaced repetition
          </button>
          <p className="text-xs text-gray-600">Your choice sets the schedule; your next review takes over again.</p>
        </div>

        <div className="grid gap-2">
          {suspended ? (
            <button type="button" data-testid="restore-word" className={btn} onClick={() => void restoreWord(card.id)}>
              Restore to my list
            </button>
          ) : (
            <>
              {!inList && (
                <button type="button" data-testid="add-to-list" className={btn} onClick={() => void addWord(card.id)}>
                  Add to my list
                </button>
              )}
              <button
                type="button"
                data-testid="remove-word"
                className={`${btn} text-red-700`}
                onClick={() => {
                  void removeWord(card.id);
                  onClose();
                }}
              >
                Remove from my list
              </button>
            </>
          )}
          {word.custom && (
            <button
              type="button"
              data-testid="delete-word"
              className={`${btn} text-red-700`}
              onClick={() => {
                if (!confirm('Delete this word and its progress?')) return;
                void deleteCustomWord(card.id);
                onClose();
              }}
            >
              Delete word
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
