import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasNiqqud } from '../lib/hebrew';
import { divineProblems, parseLemmaMap } from '../lib/lemmas';
import { wordKey } from '../lib/words';
import type { DeckFile, Manifest } from './types';

const DATA = __dirname;
const readJson = <T>(p: string): T => JSON.parse(readFileSync(join(DATA, p), 'utf8')) as T;

const EXPECTED: Record<string, string[]> = {
  shacharit: [
    'shacharit-preparatory',
    'shacharit-pesukei',
    'shacharit-shema',
    'shacharit-amidah',
    'shacharit-tachanun',
    'shacharit-torah',
    'shacharit-concluding',
    'shacharit-post',
  ],
  mincha: ['mincha-ashrei', 'mincha-amidah', 'mincha-tachanun', 'mincha-aleinu'],
  maariv: ['maariv-shema', 'maariv-amidah', 'maariv-aleinu', 'maariv-seasonal', 'maariv-bedtime'],
  berachot: ['berachot-birkat-hamazon', 'berachot-common'],
};

const manifest = readJson<Manifest>('manifest.json');
const decks = new Map<string, DeckFile>(
  manifest.services.flatMap((s) => s.decks.map((d) => [d.id, readJson<DeckFile>(`decks/${d.id}.json`)] as const)),
);
const allCards = [...decks.values()].flatMap((f) => f.cards);

describe('generated decks', () => {
  it('has the expected services and deck ids', () => {
    expect(manifest.services.map((s) => s.id)).toEqual(Object.keys(EXPECTED));
    for (const s of manifest.services) expect(s.decks.map((d) => d.id)).toEqual(EXPECTED[s.id]);
  });

  it('manifest counts match deck files', () => {
    for (const s of manifest.services)
      for (const d of s.decks) {
        const f = decks.get(d.id)!;
        expect(f.serviceId).toBe(s.id);
        expect(d.phraseCount).toBe(0);
        expect(d.vocabCount).toBe(f.cards.length);
        expect(f.prayers).toEqual([...new Set(f.cards.map((c) => c.prayer))]);
      }
    expect(manifest.totalUniqueWords).toBe(new Set(allCards.map((c) => c.id)).size);
  });

  it('every card is a vocab word with niqqud, a gloss and clean text', () => {
    for (const c of allCards) {
      expect(c.type, c.id).toBe('vocab');
      expect(hasNiqqud(c.he), c.id).toBe(true);
      expect(c.he, c.id).not.toMatch(/\s/);
      expect(c.he + c.en, c.id).not.toMatch(/[<>\uFFFD]|&\w+;/);
      expect(c.en.trim(), c.id).not.toBe('');
      expect(c.id, c.id).toMatch(/^l:/);
    }
  });

  it('orders are 0..n-1 and ids unique within a deck', () => {
    for (const f of decks.values()) {
      expect(f.cards.map((c) => c.order)).toEqual(f.cards.map((_, i) => i));
      expect(new Set(f.cards.map((c) => c.id)).size).toBe(f.cards.length);
    }
  });

  it('an id has the same Hebrew in every deck', () => {
    const he = new Map<string, string>();
    for (const c of allCards) expect(he.get(c.id) ?? c.he, c.id).toBe(c.he), he.set(c.id, c.he);
  });

  it('data is complete: every deck well populated', () => {
    const map = parseLemmaMap(readFileSync(join(DATA, '../../scripts/lemmas/lemma_map.tsv'), 'utf8'));
    const lemmaCount = new Set([...map.values()].filter((v) => v !== '-')).size;
    expect(manifest.totalUniqueWords).toBe(lemmaCount);
    expect(lemmaCount).toBe(2062);
    for (const [id, f] of decks) expect(f.cards.length, id).toBeGreaterThanOrEqual(130);
    for (const c of allCards) {
      expect(c.en.trim(), c.id).not.toBe('');
      expect(hasNiqqud(c.he), c.id).toBe(true);
    }
  });

  it('curated ids are present', () => {
    const ids = new Set(allCards.flatMap((c) => [c.id, ...(c.aliases ?? [])]));
    for (const id of ['v:modeh', 'v:shema', 'v:baruch']) expect(ids.has(id), id).toBe(true);
  });

  it('no card shows a Name of God', () => {
    expect(divineProblems([...decks.values()])).toEqual([]);
  });

  it('lemma cards (when present) carry forms and legacy aliases', () => {
    for (const c of allCards.filter((x) => x.id.startsWith('l:'))) {
      expect(c.forms?.length, c.id).toBeGreaterThan(0);
      expect(c.forms!.length, c.id).toBeLessThanOrEqual(8);
      expect(c.aliases?.length ?? 0, c.id).toBeGreaterThan(0);
    }
  });

  it('card Hebrew never contains a homograph tag', () => {
    for (const c of allCards) expect(c.he, c.id).not.toContain('#');
  });

  it('a lemma shared by several decks has one id', () => {
    for (const he of ['לָתֵת', 'לִשְׁמֹר']) {
      const hits = [...decks.values()].flatMap((f) => f.cards.filter((c) => wordKey(c.he) === wordKey(he) && !c.id.includes('#')).map((c) => [f.id, c.id]));
      expect(new Set(hits.map(([d]) => d)).size, he).toBeGreaterThanOrEqual(2);
      expect(new Set(hits.map(([, id]) => id)).size, he).toBe(1);
    }
  });
});
