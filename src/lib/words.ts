import { stripCantillation } from './hebrew';

const MAQAF = '\u05BE';
const KEEP_RE = /[^\u05D0-\u05EA\u05F0-\u05F2\u05B0-\u05C2\u05C4\u05C5\u05C7]/g;
const DROP_MARKS_RE = /[\u05BD\u05BE\u05C0]/g;
const LETTER_RE = /[\u05D0-\u05EA\u05F0-\u05F2]/;
const VOWEL_RE = /[\u05B0-\u05BB\u05C7]/;
const DAGESH_LETTERS = 'בגדכפת';

export interface Token {
  /** original text (niqqud kept, meteg and cantillation removed, punctuation kept) */
  text: string;
  /** letters and points only; '' if none */
  surface: string;
  /** surface if this token counts as a vocalized word */
  word?: string;
}

export function surfaceOf(token: string): string {
  return token.replace(KEEP_RE, '').replace(DROP_MARKS_RE, '');
}

export function isWordSurface(surface: string): boolean {
  return LETTER_RE.test(surface) && VOWEL_RE.test(surface);
}

export function wordKey(surface: string): string {
  const s = surface.replace(/\u05BA/g, '\u05B9').replace(/\u05BD/g, '').normalize('NFD');
  const first = [...s].findIndex((c) => LETTER_RE.test(c));
  if (first < 0 || !DAGESH_LETTERS.includes(s[first])) return s;
  let end = first + 1;
  while (end < s.length && !LETTER_RE.test(s[end])) end++;
  return s.slice(0, first + 1) + s.slice(first + 1, end).replace(/\u05BC/g, '') + s.slice(end);
}

export function tokenize(he: string): Token[] {
  const cleaned = stripCantillation(he).replace(/[\u2011\u00AD]/g, '');
  const texts: string[] = [];
  for (const chunk of cleaned.split(/\s+/).filter(Boolean)) {
    const pieces = chunk.split(MAQAF);
    pieces.forEach((p, i) => {
      const more = i < pieces.length - 1;
      if (p) texts.push(p + (more ? MAQAF : ''));
      else if (more && texts.length) texts[texts.length - 1] += MAQAF;
    });
  }
  return texts.map((raw) => {
    const text = raw.replace(/\u05BD/g, '');
    const surface = surfaceOf(raw);
    return { text, surface, word: isWordSurface(surface) ? surface : undefined };
  });
}

export function joinTokens(texts: string[]): string {
  return texts.reduce((acc, t) => (!acc ? t : acc.endsWith(MAQAF) ? acc + t : `${acc} ${t}`), '');
}

export function contextAround(tokens: Token[], i: number, n = 4): { before: string; after: string } {
  return {
    before: joinTokens(tokens.slice(Math.max(0, i - n), i).map((t) => t.text)),
    after: joinTokens(tokens.slice(i + 1, i + 1 + n).map((t) => t.text)),
  };
}
