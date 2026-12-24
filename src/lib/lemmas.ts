import type { Card } from '../data/types';
import { isForbiddenWord } from './hebrew';
import { surfaceOf, wordKey } from './words';

export const POS_LABELS: Record<string, string> = {
  v: 'verb',
  n: 'noun',
  a: 'adjective',
  p: 'particle/preposition',
  r: 'pronoun',
  pn: 'proper noun',
  num: 'number',
  x: 'expression',
};

export const EXCLUDE = '-';
export const MAX_FORMS = 8;
const FORBIDDEN_EN = /\b(adonai|adonoy|elohim|shaddai|yah|jehovah|yahweh|yhwh)\b/i;

export interface LemmaEntry {
  raw: string;
  he: string;
  tag: string;
  pos: string;
  en: string;
  root?: string;
  notes?: string;
}

const rows = (text: string) =>
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line, i) => ({ line, n: i + 1 }))
    .filter(({ line }) => line.trim() && !line.startsWith('#'));

const formKey = (form: string) => wordKey(surfaceOf(form));

/** form -> lemma raw id (or '-' for excluded), keyed by wordKey(form). Later rows win. */
export function parseLemmaMap(text: string, warn: (m: string) => void = () => {}): Map<string, string> {
  const out = new Map<string, string>();
  for (const { line, n } of rows(text)) {
    const [form = '', lemma = ''] = line.split('\t').map((s) => s.trim());
    if (!form || !lemma) {
      warn(`lemma_map.tsv:${n}: needs form and lemma, ignored`);
      continue;
    }
    const key = formKey(form);
    const prev = out.get(key);
    if (prev !== undefined && prev !== lemma) warn(`lemma_map.tsv:${n}: ${form} remapped ${prev} -> ${lemma}`);
    out.set(key, lemma);
  }
  return out;
}

export function splitLemma(raw: string): { he: string; tag: string } {
  const i = raw.indexOf('#');
  return i < 0 ? { he: raw, tag: '' } : { he: raw.slice(0, i), tag: raw.slice(i + 1) };
}

export function parseLemmas(text: string, warn: (m: string) => void = () => {}): Map<string, LemmaEntry> {
  const out = new Map<string, LemmaEntry>();
  for (const { line, n } of rows(text)) {
    const [raw = '', pos = '', en = '', root = '', notes = ''] = line.split('\t').map((s) => s.trim());
    if (!raw) continue;
    if (out.has(raw)) warn(`lemmas.tsv:${n}: duplicate lemma ${raw}, later row wins`);
    out.set(raw, { raw, ...splitLemma(raw), pos, en, root: root || undefined, notes: notes || undefined });
  }
  return out;
}

export const lemmaId = (raw: string): string => {
  const { he, tag } = splitLemma(raw);
  return `l:${formKey(he)}${tag ? `#${tag}` : ''}`;
};

export interface LemmaOcc {
  key: string;
  surface: string;
  prayer: string;
  ref: string;
  before: string;
  after: string;
  en: string;
}

export interface LemmaContext {
  map: Map<string, string>;
  lemmas: Map<string, LemmaEntry>;
  /** corpus-wide occurrences per lemma raw id */
  freq: Map<string, number>;
  /** canonical display surface per form key */
  display: Map<string, string>;
  /** legacy card ids per lemma raw id */
  aliases: Map<string, string[]>;
  maxCtxEnWords?: number;
}

/** One card per lemma for a deck's occurrences (in liturgical order). Unmapped and excluded forms are skipped. */
export function buildLemmaCards(occs: LemmaOcc[], c: LemmaContext): Card[] {
  const cards: Card[] = [];
  const byLemma = new Map<string, Card>();
  for (const o of occs) {
    const raw = c.map.get(o.key);
    if (!raw || raw === EXCLUDE) continue;
    const entry = c.lemmas.get(raw);
    if (!entry) continue;
    const form = c.display.get(o.key) ?? o.surface;
    let card = byLemma.get(raw);
    if (!card) {
      card = {
        id: lemmaId(raw),
        type: 'vocab',
        he: entry.he,
        en: entry.en,
        prayer: o.prayer,
        ref: o.ref,
        order: cards.length,
        freq: c.freq.get(raw),
        forms: [],
        aliases: c.aliases.get(raw) ?? [],
      };
      if (entry.root) card.root = entry.root;
      if (POS_LABELS[entry.pos]) card.partOfSpeech = POS_LABELS[entry.pos];
      if (entry.notes) card.notes = entry.notes;
      const en = o.en.replace(/\s+/g, ' ').trim();
      card.ctx = {
        before: o.before,
        after: o.after,
        word: o.surface,
        ...(en && en.split(/\s+/).length <= (c.maxCtxEnWords ?? 40) ? { en } : {}),
      };
      byLemma.set(raw, card);
      cards.push(card);
    }
    if (card.forms!.length < MAX_FORMS && !card.forms!.includes(form)) card.forms!.push(form);
  }
  return cards;
}

/** Problems in the lemma data itself (strict mode). */
export function checkLemmaData(corpusKeys: string[], display: Map<string, string>, map: Map<string, string>, lemmas: Map<string, LemmaEntry>) {
  const unmapped = corpusKeys.filter((k) => !map.has(k)).map((k) => display.get(k) ?? k);
  const missingLemmas = [...new Set([...map.values()].filter((v) => v !== EXCLUDE && !lemmas.has(v)))];
  const badLemmas = [...lemmas.values()]
    .filter((l) => !l.en || !POS_LABELS[l.pos] || !l.he)
    .map((l) => `${l.raw}${!l.en ? ' (empty en)' : ''}${!POS_LABELS[l.pos] ? ` (bad pos "${l.pos}")` : ''}`);
  return { unmapped, missingLemmas, badLemmas };
}

/** Divine-name safety: no card may be (or show) a Name of God. */
export function divineProblems(decks: { id: string; cards: Card[] }[]): string[] {
  const errs: string[] = [];
  for (const d of decks)
    for (const c of d.cards) {
      for (const w of [c.he, ...(c.forms ?? [])])
        if (isForbiddenWord(w)) errs.push(`${d.id} ${c.id}: divine name in "${w}"`);
      if (FORBIDDEN_EN.test(c.en)) errs.push(`${d.id} ${c.id}: divine name in English "${c.en}"`);
    }
  return errs;
}
