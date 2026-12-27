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
  before: string;
  after: string;
  en: string;
}

export interface LemmaContext {
  map: Map<string, string>;
  lemmas: Map<string, LemmaEntry>;
  /** canonical display surface per form key */
  display: Map<string, string>;
  maxCtxEnWords?: number;
}

export interface BuiltCard {
  raw: string;
  id: string;
  prayer: string;
  order: number;
  /** forms seen in this deck, first-occurrence order (capped) */
  forms: string[];
  ctx: { before: string; word: string; after: string; en?: string };
}

/** One card per lemma for a deck's occurrences (in liturgical order). Unmapped and excluded forms are skipped. */
export function buildLemmaCards(occs: LemmaOcc[], c: LemmaContext): BuiltCard[] {
  const cards: BuiltCard[] = [];
  const byLemma = new Map<string, BuiltCard>();
  for (const o of occs) {
    const raw = c.map.get(o.key);
    if (!raw || raw === EXCLUDE || !c.lemmas.has(raw)) continue;
    const form = c.display.get(o.key) ?? o.surface;
    let card = byLemma.get(raw);
    if (!card) {
      const en = o.en.replace(/\s+/g, ' ').trim();
      card = {
        raw,
        id: lemmaId(raw),
        prayer: o.prayer,
        order: cards.length,
        forms: [],
        ctx: {
          before: o.before,
          word: o.surface,
          after: o.after,
          ...(en && en.split(/\s+/).length <= (c.maxCtxEnWords ?? 40) ? { en } : {}),
        },
      };
      byLemma.set(raw, card);
      cards.push(card);
    }
    if (card.forms.length < MAX_FORMS && !card.forms.includes(form)) card.forms.push(form);
  }
  return cards;
}

/** Every corpus form of each lemma, first-occurrence order, deduplicated by wordKey. */
export function lemmaForms(occs: { key: string }[], map: Map<string, string>, display: Map<string, string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const o of occs) {
    const raw = map.get(o.key);
    if (!raw || raw === EXCLUDE || seen.has(o.key)) continue;
    seen.add(o.key);
    const list = out.get(raw) ?? [];
    list.push(display.get(o.key) ?? o.key);
    out.set(raw, list);
  }
  return out;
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

/** Divine-name safety: nothing shown to the user may be (or contain) a Name of God. */
export function divineProblems(items: { id: string; he: string; en: string; forms?: string[] }[]): string[] {
  const errs: string[] = [];
  for (const c of items) {
    for (const w of [c.he, ...(c.forms ?? [])]) if (isForbiddenWord(w)) errs.push(`${c.id}: divine name in "${w}"`);
    if (FORBIDDEN_EN.test(c.en)) errs.push(`${c.id}: divine name in English "${c.en}"`);
  }
  return errs;
}
