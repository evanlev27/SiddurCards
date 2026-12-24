import { formatInterval } from '../lib/counts';
import type { Rating } from '../lib/sm2';

const BUTTONS: { rating: Rating; label: string; cls: string }[] = [
  { rating: 'again', label: 'Again', cls: 'bg-red-600' },
  { rating: 'hard', label: 'Hard', cls: 'bg-amber-600' },
  { rating: 'good', label: 'Good', cls: 'bg-emerald-700' },
  { rating: 'easy', label: 'Easy', cls: 'bg-sky-700' },
];

interface Props {
  flipped: boolean;
  intervals: Record<Rating, number>;
  disabled?: boolean;
  onFlip: () => void;
  onRate: (r: Rating) => void;
}

export function RatingBar({ flipped, intervals, disabled, onFlip, onRate }: Props) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-navy/10 bg-white px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-xl">
        {flipped ? (
          <div className="grid grid-cols-4 gap-2">
            {BUTTONS.map((b) => (
              <button
                key={b.rating}
                type="button"
                data-testid={`rate-${b.rating}`}
                disabled={disabled}
                onClick={() => onRate(b.rating)}
                className={`flex min-h-16 flex-col items-center justify-center rounded-xl text-white active:opacity-80 disabled:opacity-60 ${b.cls}`}
              >
                <span className="text-base font-semibold">{b.label}</span>
                <span className="text-xs opacity-90">{formatInterval(intervals[b.rating])}</span>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            data-testid="flip"
            onClick={onFlip}
            className="min-h-16 w-full rounded-xl bg-navy text-lg font-semibold text-white active:opacity-80"
          >
            Show answer
          </button>
        )}
      </div>
    </div>
  );
}
