export const NIQQUD_RE = /[\u0591-\u05BD\u05BF-\u05C7]/g;

export function stripNiqqud(s: string): string {
  return s.replace(NIQQUD_RE, '');
}

export function hasNiqqud(s: string): boolean {
  return /[\u05B0-\u05BC\u05C1\u05C2\u05C7]/.test(s);
}

export function isHebrew(s: string): boolean {
  return /[\u0590-\u05FF]/.test(s);
}

export function stripCantillation(s: string): string {
  return s.replace(/[\u0591-\u05AF\u05C0]/g, '');
}

const JOINER_RE = /(?<=[\u0590-\u05FF])[\u2011\u00AD](?=[\u0590-\u05FF])/g;
const SEPARATOR_RE = /(\s+|\u05BE)/;
const UNIT_RE = /[\u05D0-\u05EA][\u0591-\u05BD\u05BF-\u05C7]*/g;
const PREFIX_LETTERS = 'והבלכמש';
const SHIN_DOT = '\u05C1';
const SIN_DOT = '\u05C2';
const HOLAM = '\u05B9';
const TSERE = '\u05B5';
const MAPPIQ = '\u05BC';

const NAME_CORES = new Set(['יהוה', 'יי', 'אדני']);
const ELOHIM_CORES = new Set(['אלהים', 'אלהי', 'אלהינו', 'אלהיך', 'אלהיכם', 'אלהיהם', 'אלהיו', 'אלהיה', 'אלוה', 'אלהא', 'אלהין']);
const ELOHIM_ANY_VOWEL = new Set(['אלוה', 'אלהא', 'אלהין']);

export type DivineKind = 'name' | 'elohim' | 'yah' | 'halleluyah' | 'shaddai' | 'el';

interface Unit {
  letter: string;
  marks: string;
  start: number;
  end: number;
  key: string;
}

export interface DivineMatch {
  kind: DivineKind;
  token: string;
  core: Unit[];
}

function unitsOf(token: string): Unit[] {
  return [...token.matchAll(UNIT_RE)].map((m) => {
    const letter = m[0][0];
    const marks = m[0].slice(1);
    const dot = marks.includes(SHIN_DOT) ? SHIN_DOT : marks.includes(SIN_DOT) ? SIN_DOT : '';
    return { letter, marks, start: m.index!, end: m.index! + m[0].length, key: letter + dot };
  });
}

/** The abbreviation יי is only the Name with a qamats on the second yod (or unvocalized); בִּכְיִי ("my weeping") is not. */
const isAbbreviationVowels = (core: Unit[]) => core[1].marks.includes('\u05B8') || (!core[0].marks && !core[1].marks);

/** Detects a divine name (or a Name-derived word) in one token, allowing up to two prefix letters. */
export function divineMatch(raw: string): DivineMatch | null {
  const token = raw.replace(/[\u2011\u00AD]/g, '');
  const us = unitsOf(token);
  for (let k = 0; k <= 2 && k < us.length; k++) {
    if (k > 0 && !PREFIX_LETTERS.includes(us[k - 1].letter)) break;
    const core = us.slice(k);
    const key = core.map((u) => u.key).join('');
    let kind: DivineKind | null = null;
    if (NAME_CORES.has(key) && (key !== 'יי' || isAbbreviationVowels(core))) kind = 'name';
    else if (ELOHIM_CORES.has(key) && (ELOHIM_ANY_VOWEL.has(key) || core[1].marks.includes(HOLAM))) kind = 'elohim';
    else if (key === 'יה' && core[1].marks.includes(MAPPIQ)) kind = 'yah';
    else if (key === 'הללויה') kind = 'halleluyah';
    else if (key === 'שׁדי') kind = 'shaddai';
    else if (key === 'אל' && core[0].marks.includes(TSERE)) kind = 'el';
    if (kind) return { kind, token, core };
  }
  for (let k = Math.min(2, us.length - 1); k >= 0; k--) {
    if (us.slice(0, k).some((u) => !PREFIX_LETTERS.includes(u.letter))) continue;
    const core = us.slice(k);
    if (core.map((u) => u.key).join('').includes('יהוה')) return { kind: 'name', token, core };
  }
  return null;
}

/** True for tokens that must never appear on a card or be spoken (Names of God). */
export function isForbiddenWord(token: string): boolean {
  const m = divineMatch(token);
  return !!m && m.kind !== 'el' && m.kind !== 'halleluyah';
}

function replaceDivine(raw: string): string {
  const m = divineMatch(raw);
  if (!m) return raw;
  const { kind, token: t, core } = m;
  const head = t.slice(0, core[0].start);
  const last = core[core.length - 1].end;
  const tail = t.slice(last);
  if (kind === 'elohim') {
    const idx = core.map((u) => u.key).join('').startsWith('אלוה') ? 3 : 2;
    const h = core[idx];
    return head + t.slice(core[0].start, h.start) + 'ק' + h.marks + t.slice(h.end, last) + tail;
  }
  const say = { name: 'הַשֵּׁם', yah: 'קָהּ', halleluyah: 'הַלְלוּקָהּ', shaddai: 'שַׁקַּי', el: 'קֵל' }[kind];
  return head + say + tail;
}

/** Hebrew text for TTS: Names of God are replaced by how they are said outside prayer. */
export function speechText(he: string): string {
  return he
    .replace(JOINER_RE, '')
    .split(SEPARATOR_RE)
    .map((tok) => (!tok || SEPARATOR_RE.test(tok) ? tok : replaceDivine(tok)))
    .join('');
}
