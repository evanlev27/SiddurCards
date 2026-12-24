import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { hasNiqqud, stripCantillation } from '../src/lib/hebrew';
import { buildLemmaCards, checkLemmaData, divineProblems, EXCLUDE, parseLemmaMap, parseLemmas } from '../src/lib/lemmas';
import { contextAround, tokenize, wordKey } from '../src/lib/words';
import type { DeckFile, Manifest } from '../src/data/types';
import { ENGLISH_VERSION, HEBREW_VERSION, LABELS, REF_PREFIX, SERVICES } from './deck_config';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, 'scripts', '.cache');
const OUT_DIR = process.env.DATA_OUT_DIR ?? join(ROOT, 'src', 'data');
const GLOSS_DIR = join(ROOT, 'scripts', 'glosses');
const LEMMA_MAP_PATH = join(ROOT, 'scripts', 'lemmas', 'lemma_map.tsv');
const LEMMAS_PATH = join(ROOT, 'scripts', 'lemmas', 'lemmas.tsv');
const SEED_PATH = join(ROOT, 'scripts', 'vocab_seed.json');
const INDEX_URL = 'https://www.sefaria.org/api/v2/raw/index/Siddur_Ashkenaz';
const MAX_CTX_EN_WORDS = 40;
const ARGS = new Set(process.argv.slice(2));
const ALLOW_MISSING = ARGS.has('--allow-missing') || process.env.ALLOW_MISSING === '1';
const WORKLIST = ARGS.has('--worklist');
const REMAINING_ONLY = ARGS.has('--remaining');

const warnings: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- fetching ----------

let netDelay = 300;

async function fetchCached(url: string, cacheName: string): Promise<unknown> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, cacheName);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  let lastErr: unknown;
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(netDelay + attempt * 5000);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`HTTP ${res.status}: ${body.replace(/\s+/g, ' ').slice(0, 120)}`);
      }
      const json = await res.json();
      netDelay = Math.max(300, netDelay * 0.8);
      writeFileSync(file, JSON.stringify(json));
      return json;
    } catch (e) {
      lastErr = e;
      if (e instanceof Error && /HTTP 429/.test(e.message)) {
        netDelay = Math.min(6000, netDelay * 2);
        console.log(`  rate limited; delay now ${Math.round(netDelay)}ms (${cacheName})`);
      }
      if (e instanceof Error && /HTTP 4(?!29)\d\d/.test(e.message)) break;
    }
  }
  throw lastErr;
}

interface SchemaNode {
  titles?: { lang: string; text: string; primary?: boolean }[];
  nodes?: SchemaNode[];
}

function enTitles(n: SchemaNode): string[] {
  return (n.titles ?? []).filter((t) => t.lang === 'en').map((t) => t.text);
}
function primaryEn(n: SchemaNode): string {
  const t = (n.titles ?? []).find((x) => x.lang === 'en' && x.primary) ?? (n.titles ?? []).find((x) => x.lang === 'en');
  if (!t) throw new Error('schema node without English title');
  return t.text;
}

interface Leaf {
  ref: string;
  label: string;
}

function resolveLeaves(root: SchemaNode, path: string, except: string[] = []): Leaf[] {
  let node = root;
  const titles: string[] = [];
  for (const seg of path.split(', ')) {
    const next = (node.nodes ?? []).find((c) => enTitles(c).includes(seg));
    if (!next) throw new Error(`index: no node "${seg}" while resolving "${path}"`);
    node = next;
    titles.push(primaryEn(next));
  }
  const out: Leaf[] = [];
  const walk = (n: SchemaNode, trail: string[], top: boolean) => {
    if (!n.nodes?.length) {
      const title = trail[trail.length - 1];
      out.push({ ref: REF_PREFIX + trail.join(', '), label: LABELS[title] ?? title });
      return;
    }
    for (const c of n.nodes) {
      const t = primaryEn(c);
      if (top && except.includes(t)) continue;
      walk(c, [...trail, t], false);
    }
  };
  walk(node, titles, true);
  return out;
}

interface Version {
  language: string;
  text: unknown;
}

interface RefText {
  he: string[];
  en: (string | undefined)[];
  nested: boolean;
  fallbackHe: boolean;
}

function flatten(t: unknown, state: { nested: boolean }, depth = 0): string[] {
  if (typeof t === 'string') return [t];
  if (!Array.isArray(t)) return [];
  if (depth > 0 && t.some((x) => Array.isArray(x))) state.nested = true;
  return t.flatMap((x) => {
    if (Array.isArray(x)) state.nested = true;
    return flatten(x, state, depth + 1);
  });
}

async function fetchRef(ref: string): Promise<RefText | null> {
  const base = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}`;
  const key = createHash('sha1').update(ref).digest('hex').slice(0, 16);
  const pick = (json: { versions?: Version[] }, lang: string, state: { nested: boolean }): string[] | null => {
    const v = (json.versions ?? []).find((x) => x.language === lang);
    return v ? flatten(v.text, state) : null;
  };
  const get = (url: string, name: string) =>
    fetchCached(url, name).catch((e: Error) => {
      if (/HTTP 404/.test(e.message)) return { versions: [] };
      throw e;
    }) as Promise<{ versions?: Version[] }>;
  const metsudah = await get(
    `${base}?version=${encodeURIComponent(HEBREW_VERSION)}&version=${encodeURIComponent(ENGLISH_VERSION)}`,
    `ref-${key}.json`,
  );
  const state = { nested: false };
  let he = pick(metsudah, 'he', state);
  let en = pick(metsudah, 'en', state);
  let fallbackHe = false;
  let pairAligned = true;
  if (!he?.some((s) => s.trim())) {
    const fb = await get(`${base}?version=hebrew&version=english`, `ref-${key}-fallback.json`);
    he = pick(fb, 'he', state);
    en = pick(fb, 'en', state);
    fallbackHe = true;
    pairAligned = false;
  }
  if (!he?.some((s) => s.trim())) return null;
  const aligned = state.nested ? he.length === en?.length : pairAligned || he.length === en?.length;
  return { he, en: he.map((_, i) => (aligned ? en?.[i] : undefined)), nested: state.nested, fallbackHe };
}

// ---------- cleaning ----------

const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const collapse = (s: string) => s.replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();

function htmlText(html: string, removeSelectors: string[]): string {
  const root = parse(html.replace(/<br\s*\/?>/gi, ' '));
  for (const sel of removeSelectors) root.querySelectorAll(sel).forEach((e) => e.remove());
  return root.text;
}

export function cleanHebrew(raw: string): string {
  return collapse(stripCantillation(htmlText(raw, ['small'])));
}

export function cleanEnglish(raw: string): string {
  return collapse(htmlText(raw, ['sup.footnote-marker', 'i.footnote']));
}

// ---------- phrase splitting ----------

export function splitHebrew(he: string): string[] {
  return he
    .split(/(?<=[:\u05C3])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;

const ABBREV_RE = /\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|Ps|Gen|Ex|Num|Deut|Lev)\.$/;

function splitBy(en: string, enders: string, minWords: number, smart: boolean): string[] {
  const re = new RegExp(String.raw`(?<=[${enders}]["”’')\]]*)\s+(?=["“‘'(\[]*[A-Z])`);
  const raw = en.split(re).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  let carry = '';
  for (let piece of raw) {
    if (carry) {
      piece = `${carry} ${piece}`;
      carry = '';
    }
    const prev = out[out.length - 1];
    if (prev !== undefined && (ABBREV_RE.test(prev) || wc(piece) < minWords)) {
      out[out.length - 1] = `${prev} ${piece}`;
    } else if (prev !== undefined && smart && wc(piece) <= 4 && /^(Selah|Amen|Amein)\W*$/i.test(piece)) {
      out[out.length - 1] = `${prev} ${piece}`;
    } else if (smart && wc(piece) <= 5 && /[!:]$/.test(piece) && raw.length > 1 && piece !== raw[raw.length - 1]) {
      carry = piece;
    } else {
      out.push(piece);
    }
  }
  if (carry) out.push(carry);
  return out;
}

export function splitEnglishTo(en: string, target: number): string[] | null {
  for (const enders of ['.?!', '.?!;', '.?!;:']) {
    for (const smart of [false, true]) {
      for (const minWords of [1, 2, 3]) {
        const parts = splitBy(en, enders, minWords, smart);
        if (parts.length === target) return parts;
      }
    }
  }
  return null;
}

function plausible(he: string[], en: string[]): boolean {
  return he.every((h, i) => {
    const a = wc(h);
    const b = wc(en[i]);
    if (a < 3 && b < 3) return true;
    const ratio = b / a;
    return ratio >= 0.4 && ratio <= 6;
  });
}

// ---------- corpus ----------

interface Occurrence {
  key: string;
  surface: string;
  deckId: string;
  prayer: string;
  ref: string;
  before: string;
  after: string;
  en: string;
}

interface SeedCard {
  id: string;
  he: string;
  en: string;
  root?: string;
  partOfSpeech?: string;
  notes?: string;
}

interface Gloss {
  id: string;
  en: string;
  root?: string;
  partOfSpeech?: string;
  notes?: string;
  curated: boolean;
}

function readCurated(): Map<string, Gloss> {
  const out = new Map<string, Gloss>();
  if (!existsSync(SEED_PATH)) return out;
  const { cards = [] } = JSON.parse(readFileSync(SEED_PATH, 'utf8')) as { cards?: SeedCard[] };
  for (const c of cards) {
    if (/\s/.test(c.he.trim())) continue;
    const key = wordKey(surfaceOfWord(c.he));
    if (!out.has(key)) out.set(key, { id: c.id, en: c.en, root: c.root, partOfSpeech: c.partOfSpeech, notes: c.notes, curated: true });
  }
  return out;
}

const surfaceOfWord = (he: string) => tokenize(he)[0]?.surface ?? '';

function readGlosses(): Map<string, Gloss> {
  const out = new Map<string, Gloss>();
  if (!existsSync(GLOSS_DIR)) return out;
  const files = readdirSync(GLOSS_DIR).filter((f) => f.endsWith('.tsv') && f !== 'worklist.tsv').sort();
  for (const f of files) {
    readFileSync(join(GLOSS_DIR, f), 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (!line.trim() || line.startsWith('#')) return;
        const [form = '', en = '', root = '', notes = ''] = line.split('\t').map((s) => s.trim());
        if (!form || !en) {
          warnings.push(`${f}:${i + 1}: missing form or English, ignored`);
          return;
        }
        const key = wordKey(surfaceOfWord(form));
        if (out.has(key)) warnings.push(`${f}:${i + 1}: duplicate gloss for ${form}, later entry wins`);
        out.set(key, { id: `w:${key}`, en, root: root || undefined, notes: notes || undefined, curated: false });
      });
  }
  return out;
}

async function collectOccurrences(schemaRoot: SchemaNode) {
  const occs: Occurrence[] = [];
  const noHebrew: string[] = [];
  const failures: string[] = [];
  const leafCounts = new Map<string, number>();
  for (const service of SERVICES) {
    for (const deck of service.decks) {
      const seen = new Set<string>();
      const leaves = deck.nodes.flatMap((n) => resolveLeaves(schemaRoot, n.all, n.except)).filter((l) => !seen.has(l.ref) && seen.add(l.ref));
      leafCounts.set(deck.id, leaves.length);
      for (const leaf of leaves) {
        let data: RefText | null;
        try {
          data = await fetchRef(leaf.ref);
        } catch (e) {
          failures.push(`${leaf.ref}: ${(e as Error).message}`);
          continue;
        }
        if (!data) {
          noHebrew.push(`${deck.id}: ${leaf.ref}`);
          continue;
        }
        if (data.fallbackHe) warnings.push(`${leaf.ref}: Metsudah Hebrew unavailable, used Sefaria default Hebrew`);
        data.he.forEach((raw, i) => {
          const he = cleanHebrew(raw);
          if (!he) return;
          const en = data.en[i] ? cleanEnglish(data.en[i]!) : '';
          const parts = splitHebrew(he);
          const enParts = parts.length > 1 && en ? splitEnglishTo(en, parts.length) : null;
          const split = enParts && plausible(parts, enParts) ? enParts : null;
          const tokens = parts.flatMap((p, pi) => tokenize(p).map((t) => ({ ...t, part: pi })));
          const ref = data.nested ? leaf.ref : `${leaf.ref}:${i + 1}`;
          tokens.forEach((t, ti) => {
            if (!t.word) return;
            occs.push({
              key: wordKey(t.word),
              surface: t.word,
              deckId: deck.id,
              prayer: leaf.label,
              ref,
              ...contextAround(tokens, ti),
              en: split ? split[t.part] : en,
            });
          });
        });
      }
    }
  }
  return { occs, noHebrew, failures, leafCounts };
}

const oneLine = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();

function writeWorklist(order: string[], first: Map<string, Occurrence>, display: Map<string, string>, freq: Map<string, number>) {
  mkdirSync(GLOSS_DIR, { recursive: true });
  const rows = ['n\tform\tfreq\tdeck\tprayer\tcontext\tenglish'];
  order.forEach((k, i) => {
    const o = first.get(k)!;
    const form = display.get(k)!;
    const ctx = [o.before, `[${form}]`, o.after].filter(Boolean).join(' ');
    const en = oneLine(o.en);
    rows.push([i + 1, form, freq.get(k), o.deckId, o.prayer, oneLine(ctx), en.length > 160 ? `${en.slice(0, 157)}...` : en].join('\t'));
  });
  writeFileSync(join(GLOSS_DIR, 'worklist.tsv'), rows.join('\n') + '\n', 'utf8');
  writeFileSync(join(GLOSS_DIR, 'worklist_forms.txt'), order.map((k) => display.get(k)).join('\n') + '\n', 'utf8');
}

async function main() {
  const schemaRoot = ((await fetchCached(INDEX_URL, 'index.json')) as { schema: SchemaNode }).schema;
  const curated = readCurated();
  const glossed = readGlosses();
  const { occs, noHebrew, failures, leafCounts } = await collectOccurrences(schemaRoot);

  if (failures.length) {
    console.error(`\nFAILED to fetch ${failures.length} ref(s):`);
    failures.forEach((f) => console.error('  - ' + f));
    process.exit(1);
  }

  const freq = new Map<string, number>();
  const surfaces = new Map<string, Map<string, number>>();
  const first = new Map<string, Occurrence>();
  for (const o of occs) {
    freq.set(o.key, (freq.get(o.key) ?? 0) + 1);
    const m = surfaces.get(o.key) ?? new Map<string, number>();
    m.set(o.surface, (m.get(o.surface) ?? 0) + 1);
    surfaces.set(o.key, m);
    if (!first.has(o.key)) first.set(o.key, o);
  }
  const display = new Map<string, string>();
  for (const [k, m] of surfaces) {
    let best = '';
    let n = 0;
    for (const [s, c] of m) if (c > n) [best, n] = [s, c];
    display.set(k, best);
  }
  const allKeys = [...first.keys()];
  const unknown = [...glossed.keys()].filter((k) => !first.has(k));
  if (unknown.length) warnings.push(`${unknown.length} gloss form(s) not found in the corpus: ${unknown.slice(0, 20).join(' ')}`);

  const perDeck = new Map<string, Map<string, Occurrence>>();
  for (const o of occs) {
    const m = perDeck.get(o.deckId) ?? new Map<string, Occurrence>();
    if (!m.has(o.key)) m.set(o.key, o);
    perDeck.set(o.deckId, m);
  }

  if (noHebrew.length) {
    console.log(`\nLeaves with NO Hebrew text (${noHebrew.length}):`);
    noHebrew.forEach((n) => console.log('  - ' + n));
  }

  if (WORKLIST) {
    const glossFor = (k: string): Gloss | undefined => curated.get(k) ?? glossed.get(k);
    const worklistKeys = allKeys.filter((k) => !curated.has(k) && !(REMAINING_ONLY && glossed.has(k)));
    const missingKeys = allKeys.filter((k) => !glossFor(k));
    console.log('\n=== Words ===');
    console.log(`unique words overall: ${allKeys.length} (occurrences ${occs.length}); curated matched: ${allKeys.filter((k) => curated.has(k)).length}; tsv-glossed: ${allKeys.filter((k) => !curated.has(k) && glossed.has(k)).length}; need glosses: ${missingKeys.length}`);
    for (const s of SERVICES)
      for (const d of s.decks) {
        const keys = [...(perDeck.get(d.id)?.keys() ?? [])];
        const cur = keys.filter((k) => curated.has(k)).length;
        const gl = keys.filter((k) => !curated.has(k) && glossed.has(k)).length;
        console.log(`  ${d.id.padEnd(26)} leaves=${String(leafCounts.get(d.id)).padStart(3)} words=${String(keys.length).padStart(5)} curated=${String(cur).padStart(3)} glossed=${String(gl).padStart(5)} need=${String(keys.length - cur - gl).padStart(5)}`);
      }
    console.log(`\nWarnings (${warnings.length}):`);
    warnings.slice(0, 40).forEach((w) => console.log('  - ' + w));
    writeWorklist(worklistKeys, first, display, freq);
    console.log(`\nWrote ${worklistKeys.length} rows to scripts/glosses/worklist.tsv and worklist_forms.txt${REMAINING_ONLY ? ' (remaining only)' : ''}`);
    return;
  }

  // ---- lemma cards
  if (!existsSync(LEMMA_MAP_PATH) || !existsSync(LEMMAS_PATH)) {
    console.error(`\nMissing lemma data: ${LEMMA_MAP_PATH} and ${LEMMAS_PATH} are required.`);
    process.exit(1);
  }
  const lemmaMap = parseLemmaMap(readFileSync(LEMMA_MAP_PATH, 'utf8'), (m) => warnings.push(m));
  const lemmas = parseLemmas(readFileSync(LEMMAS_PATH, 'utf8'), (m) => warnings.push(m));
  const stale = [...lemmaMap.keys()].filter((k) => !first.has(k));
  if (stale.length) warnings.push(`${stale.length} lemma_map form(s) not in the corpus`);
  const problems = checkLemmaData(allKeys, display, lemmaMap, lemmas);
  const excluded = allKeys.filter((k) => lemmaMap.get(k) === EXCLUDE).length;
  console.log('\n=== Lemmas ===');
  console.log(`corpus forms: ${allKeys.length}; mapped: ${allKeys.length - problems.unmapped.length} (excluded ${excluded}); lemmas defined: ${lemmas.size}; unmapped: ${problems.unmapped.length}; lemmas missing from lemmas.tsv: ${problems.missingLemmas.length}; bad lemma rows: ${problems.badLemmas.length}`);
  const strictErrors = [
    problems.unmapped.length && `${problems.unmapped.length} corpus form(s) have no lemma_map row. First 20: ${problems.unmapped.slice(0, 20).join(' ')}`,
    problems.missingLemmas.length && `${problems.missingLemmas.length} lemma(s) used in the map are missing from lemmas.tsv. First 20: ${problems.missingLemmas.slice(0, 20).join(' ')}`,
    problems.badLemmas.length && `${problems.badLemmas.length} lemma row(s) invalid. First 20: ${problems.badLemmas.slice(0, 20).join(' | ')}`,
  ].filter(Boolean);
  if (strictErrors.length && !ALLOW_MISSING) {
    strictErrors.forEach((e) => console.error('  - ' + e));
    console.error('Fix scripts/lemmas/*.tsv or run with --allow-missing.');
    process.exit(1);
  }
  if (strictErrors.length) console.log('--allow-missing: skipping problem forms');

  const lemmaFreq = new Map<string, number>();
  for (const o of occs) {
    const raw = lemmaMap.get(o.key);
    if (raw && raw !== EXCLUDE) lemmaFreq.set(raw, (lemmaFreq.get(raw) ?? 0) + 1);
  }
  const aliases = new Map<string, string[]>();
  for (const k of allKeys) {
    const raw = lemmaMap.get(k);
    if (!raw || raw === EXCLUDE) continue;
    const list = aliases.get(raw) ?? [];
    for (const id of [`w:${k}`, curated.get(k)?.id]) if (id && !list.includes(id)) list.push(id);
    aliases.set(raw, list);
  }
  const lctx = { map: lemmaMap, lemmas, freq: lemmaFreq, display, aliases, maxCtxEnWords: MAX_CTX_EN_WORDS };

  const deckFiles: DeckFile[] = [];
  for (const s of SERVICES)
    for (const d of s.decks) {
      const cards = buildLemmaCards(occs.filter((o) => o.deckId === d.id), lctx);
      deckFiles.push({ id: d.id, serviceId: s.id, title: d.title, prayers: [...new Set(cards.map((c) => c.prayer))], cards });
      console.log(`  ${d.id.padEnd(26)} leaves=${String(leafCounts.get(d.id)).padStart(3)} lemmas=${String(cards.length).padStart(5)}`);
    }

  const errors = [...validate(deckFiles), ...divineProblems(deckFiles)];
  if (errors.length) {
    console.error(`\nVALIDATION FAILED (${errors.length}):`);
    errors.slice(0, 50).forEach((e) => console.error('  - ' + e));
    process.exit(1);
  }
  console.log(`\nWarnings (${warnings.length}):`);
  warnings.slice(0, 40).forEach((w) => console.log('  - ' + w));

  mkdirSync(join(OUT_DIR, 'decks'), { recursive: true });
  for (const d of deckFiles) writeFileSync(join(OUT_DIR, 'decks', `${d.id}.json`), JSON.stringify(d, null, 2) + '\n', 'utf8');
  const manifest: Manifest = {
    generatedAt: new Date().toISOString(),
    source: 'Sefaria — Siddur Ashkenaz (Metsudah siddur, 1981)',
    totalUniqueWords: new Set(deckFiles.flatMap((d) => d.cards.map((c) => c.id))).size,
    services: SERVICES.map((s) => ({
      id: s.id,
      title: s.title,
      decks: deckFiles
        .filter((d) => d.serviceId === s.id)
        .map((d) => ({ id: d.id, title: d.title, phraseCount: 0, vocabCount: d.cards.length, prayers: d.prayers })),
    })),
  };
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`\nWrote ${deckFiles.length} decks, ${manifest.totalUniqueWords} unique lemma cards`);
}

function validate(decks: DeckFile[]): string[] {
  const errs: string[] = [];
  const bad = /[<>\uFFFD]|&\w+;/;
  const heById = new Map<string, string>();
  for (const d of decks) {
    const ids = new Set<string>();
    for (const c of d.cards) {
      if (!hasNiqqud(c.he)) errs.push(`${d.id} ${c.id}: Hebrew without vowels`);
      if (bad.test(c.he) || bad.test(c.en)) errs.push(`${d.id} ${c.id}: HTML/entity residue`);
      if (!c.en.trim()) errs.push(`${d.id} ${c.id}: empty English`);
      if (ids.has(c.id)) errs.push(`${d.id}: duplicate id ${c.id}`);
      ids.add(c.id);
      const prev = heById.get(c.id);
      if (prev !== undefined && prev !== c.he) errs.push(`${c.id}: differing Hebrew across decks`);
      heById.set(c.id, c.he);
    }
  }
  if (!ALLOW_MISSING)
    for (const s of SERVICES)
      if (!decks.some((d) => d.serviceId === s.id && d.cards.length > 0)) errs.push(`service ${s.id} has no non-empty deck`);
  return errs;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
