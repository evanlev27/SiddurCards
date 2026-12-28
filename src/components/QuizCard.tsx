import type { StudyCard } from '../data';
import type { Settings } from '../db/db';
import type { QuizLemma } from '../lib/quiz';
import { FormList, useGloss } from './Forms';
import { Speaker } from './Flashcard';
import { HebrewContext, HebrewText } from './HebrewText';
import { ReportCardIssue } from './ReportCardIssue';

interface Props {
  card: StudyCard;
  settings: Settings;
  options: QuizLemma[];
  /** id the user picked, once answered */
  picked: string | null;
  voices: { he: boolean; en: boolean };
  clips?: { he?: string; en?: string };
  onPick: (id: string) => void;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function QuizCard({ card, settings, options, picked, voices, clips, onPick }: Props) {
  const heToEn = settings.direction === 'he-en';
  const gloss = useGloss();
  const answered = picked !== null;
  const canSpeak = (lang: 'he' | 'en') => (settings.tts.source === 'recorded' && !!clips?.[lang]) || voices[lang];
  const here = gloss(card.ctx?.word);

  return (
    <div data-testid="quiz-card" data-card-id={card.id} data-answered={answered} className="flex min-h-0 flex-1 flex-col rounded-3xl border border-navy/10 bg-white shadow-md">
      <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3 text-xs text-gray-500">
        <span className="rounded-full bg-navy/10 px-2 py-0.5 font-medium text-navy">{card.prayer}</span>
        <span className="truncate">{card.deckTitle}</span>
        <ReportCardIssue card={card} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
        <div className="text-center">
          {heToEn ? (
            <>
              <HebrewText text={card.he} showNiqqud={settings.showNiqqud} className={`text-center ${words(card.he) <= 4 ? 'text-5xl' : 'text-3xl'}`} />
              <Speaker lang="he" text={card.he} settings={settings} enabled={canSpeak('he')} clip={clips?.he} />
            </>
          ) : (
            <>
              <p lang="en" className="text-3xl [overflow-wrap:anywhere]" data-testid="quiz-prompt">
                {card.en}
              </p>
              <Speaker lang="en" text={card.en} settings={settings} enabled={canSpeak('en')} clip={clips?.en} />
            </>
          )}
        </div>

        <div className="grid gap-2" role="group" aria-label="Choose the answer">
          {options.map((o) => {
            const correct = o.id === card.id;
            const state = !answered ? 'idle' : correct ? 'right' : o.id === picked ? 'wrong' : 'dim';
            return (
              <button
                key={o.id}
                type="button"
                data-testid="quiz-option"
                data-correct={correct}
                data-state={state}
                disabled={answered}
                onClick={() => onPick(o.id)}
                className={`min-h-14 rounded-xl border-2 px-3 py-2 text-left disabled:opacity-100 ${
                  state === 'right'
                    ? 'border-emerald-600 bg-emerald-100'
                    : state === 'wrong'
                      ? 'border-red-600 bg-red-100'
                      : state === 'dim'
                        ? 'border-navy/10 bg-gray-50 text-gray-500'
                        : 'border-navy/20 bg-white active:bg-navy/5'
                }`}
              >
                {heToEn ? (
                  <span className="text-lg [overflow-wrap:anywhere]">{o.en}</span>
                ) : (
                  <HebrewText text={o.he} showNiqqud={settings.showNiqqud} className="text-center text-2xl" />
                )}
              </button>
            );
          })}
        </div>

        {answered && (
          <div data-testid="quiz-back" className="space-y-3 border-t border-navy/10 pt-3 text-center">
            <p data-testid="quiz-result" className={`font-semibold ${picked === card.id ? 'text-emerald-700' : 'text-red-700'}`}>
              {picked === card.id ? 'Correct' : 'Not quite'}
            </p>
            {heToEn ? (
              <p className="text-xl [overflow-wrap:anywhere]">{card.en}</p>
            ) : (
              <HebrewText text={card.he} showNiqqud={settings.showNiqqud} className="text-center text-3xl" />
            )}
            {(card.partOfSpeech || card.root) && (
              <p className="text-sm text-gray-500">
                {card.partOfSpeech}
                {card.partOfSpeech && card.root ? ' · ' : ''}
                {card.root && <HebrewText as="span" tight text={card.root} showNiqqud={settings.showNiqqud} className="inline" />}
              </p>
            )}
            {card.forms && card.forms.length > 0 && card.forms.some((f) => f !== card.he) && (
              <div className="text-left">
                <div className="mb-1 text-xs font-medium text-gray-500">Forms in this deck</div>
                <FormList forms={card.forms} showNiqqud={settings.showNiqqud} />
              </div>
            )}
            {card.ctx && (
              <div className="rounded-xl bg-parchment p-3 text-left">
                <div className="mb-1 text-xs font-medium text-gray-500">In context · {card.prayer}</div>
                <HebrewContext before={card.ctx.before} word={card.ctx.word} after={card.ctx.after} showNiqqud={settings.showNiqqud} className="text-xl" />
                {here && <p className="mt-1 text-sm text-gray-800">Here: {here}</p>}
                {card.ctx.en && (
                  <p lang="en" className="mt-1 text-xs text-gray-500">
                    {card.ctx.en}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
