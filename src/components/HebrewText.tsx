import type { ElementType } from 'react';
import { stripNiqqud } from '../lib/hebrew';

interface Props {
  text: string;
  showNiqqud?: boolean;
  className?: string;
  as?: ElementType;
  tight?: boolean;
}

export function HebrewText({ text, showNiqqud = true, className = '', as: Tag = 'div', tight = false }: Props) {
  return (
    <Tag
      dir="rtl"
      lang="he"
      className={`font-hebrew ${tight ? 'leading-normal' : 'leading-[2]'} py-[0.15em] [overflow-wrap:anywhere] max-w-full [unicode-bidi:isolate] ${className}`}
    >
      {showNiqqud ? text : stripNiqqud(text)}
    </Tag>
  );
}

const HEBREW_RUN = /([\u0590-\u05FF][\u0590-\u05FF\s\u05BE-]*[\u0590-\u05FF]|[\u0590-\u05FF])/;

/** English text that may embed Hebrew words; Hebrew runs render through HebrewText. */
export function MixedText({ text, showNiqqud = true }: { text: string; showNiqqud?: boolean }) {
  return (
    <>
      {text.split(HEBREW_RUN).map((part, i) =>
        i % 2 ? <HebrewText key={i} as="span" text={part} showNiqqud={showNiqqud} className="inline" tight /> : part,
      )}
    </>
  );
}

/** `before <mark>word</mark> after` as one RTL Hebrew line of text. */
export function HebrewContext({
  before,
  word,
  after,
  showNiqqud = true,
  className = '',
}: {
  before: string;
  word: string;
  after: string;
  showNiqqud?: boolean;
  className?: string;
}) {
  const fix = (s: string) => (showNiqqud ? s : stripNiqqud(s));
  const gap = (s: string) => (s && !s.endsWith('\u05BE') ? ' ' : '');
  return (
    <div
      dir="rtl"
      lang="he"
      className={`font-hebrew leading-[2] py-[0.15em] [overflow-wrap:anywhere] max-w-full [unicode-bidi:isolate] ${className}`}
    >
      {fix(before)}
      {gap(before)}
      <mark data-testid="ctx-word" className="rounded bg-gold/30 px-1 text-inherit">
        {fix(word)}
      </mark>
      {after ? ' ' : ''}
      {fix(after)}
    </div>
  );
}
