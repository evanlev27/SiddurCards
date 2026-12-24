import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { hasNiqqud, stripCantillation } from '../src/lib/hebrew';
import type { Card, DeckFile, Manifest } from '../src/data/types';
import {
  ENGLISH_VERSION,
  HEBREW_VERSION,
  REF_PREFIX,
  SERVICES,
  type DeckConfig,
  type PrayerEntry,
} from './deck_config';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, 'scripts', '.cache');
const OUT_DIR = join(ROOT, 'src', 'data');
const SEED_PATH = join(ROOT, 'scripts', 'vocab_seed.json');
const INDEX_URL = 'https://www.sefaria.org/api/v2/raw/index/Siddur_Ashkenaz';
const LONG_WORDS = 25;

const warnings: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- fetching ----------

async function fetchCached(url: string, cacheName: string): Promise<unknown> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, cacheName);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    await sleep(300 + attempt * attempt * 4000);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`HTTP ${res.status}: ${body.replace(/\s+/g, ' ').slice(0, 120)}`);
      }
      const json = await res.json();
      writeFileSync(file, JSON.stringify(json));
      return json;
    } catch (e) {
      lastErr = e;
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

function findNode(root: SchemaNode, path: string): SchemaNode {
  let node = root;
  for (const seg of path.split(', ')) {
    const next = (node.nodes ?? []).find((c) => enTitles(c).includes(seg));
    if (!next) throw new Error(`index: no node "${seg}" while resolving "${path}"`);
    node = next;
  }
  return node;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

interface Version {
  language: string;
  text: unknown;
}

async function fetchRef(ref: string): Promise<{ he: string[]; en: string[] } | null> {
  const base = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}`;
  const key = createHash('sha1').update(ref).digest('hex').slice(0, 16);
  const pickFrom = (json: { versions?: Version[] }, lang: string): string[] | null => {
    const v = (json.versions ?? []).find((x) => x.language === lang);
    if (!v) return null;
    const t = v.text;
    if (typeof t === 'string') return [t];
    if (Array.isArray(t) && t.every((x) => typeof x === 'string')) return t as string[];
    throw new Error(`unexpected (nested) text structure for "${ref}"`);
  };
  const metsudah = (await fetchCached(
    `${base}?version=${encodeURIComponent(HEBREW_VERSION)}&version=${encodeURIComponent(ENGLISH_VERSION)}`,
    `ref-${key}.json`,
  )) as { versions?: Version[] };
  let he = pickFrom(metsudah, 'he');
  let en = pickFrom(metsudah, 'en');
  if (!he || !en) {
    const fallback = (await fetchCached(`${base}?version=hebrew&version=english`, `ref-${key}-fallback.json`)) as {
      versions?: Version[];
    };
    he = pickFrom(fallback, 'he');
    en = pickFrom(fallback, 'en');
    if (!he) throw new Error(`no Hebrew text for "${ref}"`);
    if (!en) {
      warnings.push(`${ref}: no English version available on Sefaria, prayer skipped`);
      return null;
    }
    warnings.push(`${ref}: Metsudah version unavailable, used Sefaria default he/en versions`);
  }
  if (he.length !== en.length) {
    warnings.push(`${ref}: he/en length mismatch (${he.length} vs ${en.length})`);
  }
  return { he, en };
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

const unvocalizedToken = (t: string) => /[א-ת]/.test(t) && !hasNiqqud(t);

function hasUnvocalizedRun(he: string): boolean {
  let run = 0;
  for (const t of he.split(/\s+/)) {
    if (unvocalizedToken(t)) {
      if (++run >= 3) return true;
    } else if (/[א-ת]/.test(t)) run = 0;
  }
  return false;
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

// ---------- build ----------

interface Resolved {
  ref: string;
  label: string;
  slug: string;
}

function resolvePrayers(deck: DeckConfig, schemaRoot: SchemaNode): Resolved[] {
  const out: Resolved[] = [];
  for (const spec of deck.prayers) {
    if ('childrenOf' in spec) {
      const parent = findNode(schemaRoot, spec.childrenOf);
      for (const child of parent.nodes ?? []) {
        const title = primaryEn(child);
        out.push({
          ref: `${REF_PREFIX}${spec.childrenOf}, ${title}`,
          label: spec.labelOverrides?.[title] ?? title,
          slug: slugify(spec.labelOverrides?.[title] ?? title),
        });
      }
    } else {
      const e: PrayerEntry = spec;
      findNode(schemaRoot, e.path);
      out.push({ ref: `${REF_PREFIX}${e.path}`, label: e.label, slug: e.slug });
    }
  }
  return out;
}

interface Stats {
  segments: number;
  split: number;
  whole: number;
  droppedRubric: number;
  droppedMixedRubric: number;
  droppedNoEnglish: number;
}

interface SeedCard {
  id: string;
  he: string;
  en: string;
  root?: string;
  partOfSpeech?: string;
  notes?: string;
  prayer: string;
  prayerByDeck?: Record<string, string>;
  decks: string[];
}

function readSeed(): SeedCard[] | null {
  if (!existsSync(SEED_PATH)) return null;
  const json = JSON.parse(readFileSync(SEED_PATH, 'utf8')) as { cards?: SeedCard[] };
  return json.cards ?? [];
}

function mergeVocab(deckId: string, phrases: Card[], seed: SeedCard[]): Card[] {
  const byLabel = new Map<string, Card[]>();
  for (const s of seed) {
    if (!s.decks.includes(deckId)) continue;
    const label = s.prayerByDeck?.[deckId] ?? s.prayer;
    const card: Card = { id: s.id, type: 'vocab', he: s.he, en: s.en, prayer: label, order: 0 };
    if (s.root) card.root = s.root;
    if (s.partOfSpeech) card.partOfSpeech = s.partOfSpeech;
    if (s.notes) card.notes = s.notes;
    byLabel.set(label, [...(byLabel.get(label) ?? []), card]);
  }
  const lastIdx = new Map<string, number>();
  phrases.forEach((c, i) => lastIdx.set(c.prayer, i));
  for (const label of byLabel.keys()) {
    if (!lastIdx.has(label)) throw new Error(`vocab: deck "${deckId}" has no phrase cards for prayer "${label}"`);
  }
  const merged: Card[] = [];
  phrases.forEach((c, i) => {
    merged.push(c);
    if (lastIdx.get(c.prayer) === i) merged.push(...(byLabel.get(c.prayer) ?? []));
  });
  merged.forEach((c, i) => (c.order = i));
  return merged;
}

async function main() {
  const indexJson = (await fetchCached(INDEX_URL, 'index.json')) as { schema: SchemaNode };
  const schemaRoot = indexJson.schema;

  const seed = readSeed();
  if (!seed) console.warn('WARNING: scripts/vocab_seed.json not found; building phrase cards only');

  const stats: Stats = { segments: 0, split: 0, whole: 0, droppedRubric: 0, droppedMixedRubric: 0, droppedNoEnglish: 0 };
  const deckFiles: DeckFile[] = [];
  const unresolved: string[] = [];
  const droppedMixed: string[] = [];
  const splitSamples: { id: string; he: string; en: string }[] = [];

  for (const service of SERVICES) {
    for (const deck of deckCfgs(service)) {
      let resolved: Resolved[];
      try {
        resolved = resolvePrayers(deck, schemaRoot);
      } catch (e) {
        unresolved.push(`${deck.id}: ${(e as Error).message}`);
        continue;
      }
      const phrases: Card[] = [];
      const failuresBefore = unresolved.length;
      for (const pr of resolved) {
        let data: { he: string[]; en: string[] } | null;
        try {
          data = await fetchRef(pr.ref);
        } catch (e) {
          unresolved.push(`${pr.ref}: ${(e as Error).message}`);
          continue;
        }
        if (!data) continue;
        for (let i = 0; i < data.he.length; i++) {
          const he = cleanHebrew(data.he[i] ?? '');
          const en = cleanEnglish(data.en[i] ?? '');
          if (!he || !hasNiqqud(he)) {
            stats.droppedRubric++;
            continue;
          }
          if (hasUnvocalizedRun(he)) {
            stats.droppedMixedRubric++;
            droppedMixed.push(`${deck.id} ${pr.ref}:${i + 1}`);
            continue;
          }
          if (!en) {
            stats.droppedNoEnglish++;
            warnings.push(`${pr.ref}:${i + 1}: Hebrew without English, dropped`);
            continue;
          }
          stats.segments++;
          const ref = `${pr.ref}:${i + 1}`;
          const heParts = splitHebrew(he);
          const enParts = heParts.length > 1 ? splitEnglishTo(en, heParts.length) : null;
          if (enParts && plausible(heParts, enParts)) {
            stats.split++;
            heParts.forEach((h, j) => {
              const id = `${deck.id}:${pr.slug}:${i}.${j}`;
              phrases.push(mkPhrase(id, h, enParts[j], pr.label, ref));
              if (splitSamples.length < 400) splitSamples.push({ id, he: h, en: enParts[j] });
            });
          } else {
            stats.whole++;
            phrases.push(mkPhrase(`${deck.id}:${pr.slug}:${i}`, he, en, pr.label, ref));
          }
        }
      }
      if (unresolved.length > failuresBefore) continue;
      phrases.forEach((c, i) => (c.order = i));
      const cards = seed ? mergeVocab(deck.id, phrases, seed) : phrases;
      deckFiles.push({
        id: deck.id,
        serviceId: service.id,
        title: deck.title,
        prayers: resolved.map((r) => r.label).filter((l) => phrases.some((c) => c.prayer === l)),
        cards,
      });
    }
  }

  if (unresolved.length) {
    console.error(`\nFAILED to resolve ${unresolved.length} ref(s):`);
    unresolved.forEach((u) => console.error('  - ' + u));
    process.exit(1);
  }

  const errors = validate(deckFiles);
  if (errors.length) {
    console.error(`\nVALIDATION FAILED (${errors.length}):`);
    errors.slice(0, 50).forEach((e) => console.error('  - ' + e));
    process.exit(1);
  }

  mkdirSync(join(OUT_DIR, 'decks'), { recursive: true });
  for (const d of deckFiles) writeFileSync(join(OUT_DIR, 'decks', `${d.id}.json`), JSON.stringify(d, null, 2) + '\n', 'utf8');
  const manifest: Manifest = {
    generatedAt: new Date().toISOString(),
    source: 'Sefaria — Siddur Ashkenaz (Metsudah siddur, 1981; English translation by Avrohom Davis)',
    services: SERVICES.map((s) => ({
      id: s.id,
      title: s.title,
      decks: deckFiles
        .filter((d) => d.serviceId === s.id)
        .map((d) => ({
          id: d.id,
          title: d.title,
          phraseCount: d.cards.filter((c) => c.type === 'phrase').length,
          vocabCount: d.cards.filter((c) => c.type === 'vocab').length,
          prayers: d.prayers,
        })),
    })),
  };
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  report(stats, deckFiles, splitSamples);
  console.log(`
Dropped mixed-in rubric segments (${droppedMixed.length}):`);
  droppedMixed.forEach((d) => console.log('  - ' + d));
}

function deckCfgs(s: { decks: DeckConfig[] }): DeckConfig[] {
  return s.decks;
}

function mkPhrase(id: string, he: string, en: string, prayer: string, ref: string): Card {
  const c: Card = { id, type: 'phrase', he, en, prayer, ref, order: 0 };
  if (wc(he) > LONG_WORDS) c.long = true;
  return c;
}

function validate(decks: DeckFile[]): string[] {
  const errs: string[] = [];
  const phraseIds = new Set<string>();
  const bad = /[<>\uFFFD]|&\w+;/;
  for (const d of decks) {
    const ids = new Set<string>();
    for (const c of d.cards) {
      if (!hasNiqqud(c.he)) errs.push(`${d.id} ${c.id}: Hebrew without niqqud`);
      if (bad.test(c.he) || bad.test(c.en)) errs.push(`${d.id} ${c.id}: HTML/entity residue`);
      if (!c.he.trim() || !c.en.trim()) errs.push(`${d.id} ${c.id}: empty text`);
      if (ids.has(c.id)) errs.push(`${d.id}: duplicate id ${c.id}`);
      ids.add(c.id);
      if (c.type === 'phrase') {
        if (phraseIds.has(c.id)) errs.push(`duplicate phrase id across decks ${c.id}`);
        phraseIds.add(c.id);
      }
    }
  }
  for (const s of SERVICES) {
    if (!decks.some((d) => d.serviceId === s.id && d.cards.length > 0)) errs.push(`service ${s.id} has no non-empty deck`);
  }
  return errs;
}

function report(stats: Stats, decks: DeckFile[], samples: { id: string; he: string; en: string }[]) {
  console.log('\n=== Stats ===');
  console.log(
    `segments kept: ${stats.segments}; split: ${stats.split}; kept whole: ${stats.whole}; ` +
      `dropped rubric: ${stats.droppedRubric}; dropped (no English): ${stats.droppedNoEnglish}`,
  );
  for (const d of decks) {
    const p = d.cards.filter((c) => c.type === 'phrase').length;
    console.log(`  ${d.id.padEnd(26)} phrase=${String(p).padStart(4)} vocab=${String(d.cards.length - p).padStart(3)}`);
  }
  const longest = decks
    .flatMap((d) => d.cards.filter((c) => c.type === 'phrase'))
    .sort((a, b) => wc(b.he) - wc(a.he))
    .slice(0, 10);
  console.log('\n10 longest phrase cards (Hebrew words):');
  longest.forEach((c) => console.log(`  ${wc(c.he)}  ${c.id}`));
  console.log(`\nWarnings (${warnings.length}):`);
  warnings.slice(0, 40).forEach((w) => console.log('  - ' + w));
  if (process.env.SAMPLES) {
    console.log('\nSplit samples:');
    samples.forEach((s) => console.log(`${s.id}\n  HE: ${s.he}\n  EN: ${s.en}`));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
