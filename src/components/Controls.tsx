import type { ReactNode } from 'react';

export interface SegOption<T extends string> {
  value: T;
  label: ReactNode;
  testId?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className = '',
}: {
  value: T;
  options: SegOption<T>[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" className={`inline-flex overflow-hidden rounded-lg border border-navy/30 bg-white ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          data-testid={o.testId}
          aria-label={o.ariaLabel}
          aria-pressed={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`min-h-10 px-3 text-sm font-medium transition-colors disabled:opacity-40 ${
            value === o.value ? 'bg-navy text-white' : 'text-navy'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  testId,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-navy' : 'bg-gray-300'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`}
      />
    </button>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-gray-500">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export const Panel = ({ children, className = '', testId }: { children: ReactNode; className?: string; testId?: string }) => (
  <section data-testid={testId} className={`rounded-2xl border border-navy/10 bg-white p-4 shadow-sm ${className}`}>{children}</section>
);

export const Badge = ({ children, tone = 'navy' }: { children: ReactNode; tone?: 'navy' | 'gold' | 'gray' }) => (
  <span
    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
      tone === 'navy' ? 'bg-navy/10 text-navy' : tone === 'gold' ? 'bg-gold/20 text-amber-800' : 'bg-gray-100 text-gray-600'
    }`}
  >
    {children}
  </span>
);

export const Loading = () => <div className="py-16 text-center text-gray-500">Loading…</div>;
