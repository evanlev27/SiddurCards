import { useFormGlosses } from '../hooks';
import { wordKey } from '../lib/words';
import { HebrewText } from './HebrewText';

export const useGloss = () => {
  const glosses = useFormGlosses();
  return (form: string | undefined): string | undefined => (form && glosses ? glosses[wordKey(form)] : undefined);
};

/** Tappable forms of a lemma; the selected form's meaning is shown underneath. */
export function FormChips({ forms, selected, onSelect, showNiqqud }: { forms: string[]; selected: string | undefined; onSelect: (f: string) => void; showNiqqud: boolean }) {
  const gloss = useGloss();
  const meaning = gloss(selected);
  return (
    <div data-testid="forms-block">
      <div className="mb-1 text-xs font-medium text-gray-500">Forms in this deck</div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {forms.map((f) => {
          const on = !!selected && wordKey(f) === wordKey(selected);
          return (
            <button
              key={f}
              type="button"
              data-testid="form-chip"
              aria-pressed={on}
              onClick={() => onSelect(f)}
              className={`min-h-10 rounded-full border px-3 ${on ? 'border-navy bg-navy/10' : 'border-transparent bg-parchment'}`}
            >
              <HebrewText as="span" tight text={f} showNiqqud={showNiqqud} className="text-xl" />
            </button>
          );
        })}
      </div>
      {selected && meaning && (
        <p data-testid="form-meaning" className="mt-2 text-center text-sm text-gray-800">
          <HebrewText as="span" tight text={selected} showNiqqud={showNiqqud} className="inline text-lg" /> — {meaning}
        </p>
      )}
    </div>
  );
}

/** Every form with its meaning, one per row. */
export function FormList({ forms, showNiqqud }: { forms: string[]; showNiqqud: boolean }) {
  const gloss = useGloss();
  return (
    <ul data-testid="form-list" className="max-h-48 space-y-1 overflow-y-auto rounded-lg bg-parchment p-2 text-sm">
      {forms.map((f) => (
        <li key={f} className="flex items-baseline gap-2">
          <HebrewText as="span" tight text={f} showNiqqud={showNiqqud} className="shrink-0 text-lg" />
          <span className="min-w-0 text-gray-700 [overflow-wrap:anywhere]">— {gloss(f) ?? ''}</span>
        </li>
      ))}
    </ul>
  );
}
