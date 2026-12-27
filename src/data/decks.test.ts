import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCatalog } from '.';
import { hydrateDeck } from './hydrate';
import { countCards } from '../lib/counts';
import { divineProblems, parseLemmaMap } from '../lib/lemmas';
import { hasNiqqud } from '../lib/hebrew';
import { surfaceOf, wordKey } from '../lib/words';
import type { DeckData, FormGlosses, LemmaData, Manifest } from './types';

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
const lemmas = readJson<LemmaData[]>('lemmas.json');
const glosses = readJson<FormGlosses>('form_glosses.json');
const aliases = readJson<Record<string, string>>('legacy-aliases.json');
const deckData = new Map<string, DeckData>(manifest.services.flatMap((s) => s.decks.map((d) => [d.id, readJson<DeckData>(`decks/${d.id}.json`)] as const)));
const decks = new Map([...deckData].map(([id, d]) => [id, hydrateDeck(d, lemmas, manifest.lemmaIds)]));
const lemmaMap = parseLemmaMap(readFileSync(join(DATA, '../../scripts/lemmas/lemma_map.tsv'), 'utf8'));

describe('manifest', () => {
  it('has the expected services and deck ids', () => {
    expect(manifest.services.map((s) => s.id)).toEqual(Object.keys(EXPECTED));
    for (const s of manifest.services) expect(s.decks.map((d) => d.id)).toEqual(EXPECTED[s.id]);
  });

  it('describes every lemma once, sorted by frequency', () => {
    const distinct = new Set([...lemmaMap.values()].filter((v) => v !== '-'));
    expect(manifest.totalUniqueWords).toBe(distinct.size);
    expect(manifest.lemmaIds).toHaveLength(distinct.size);
    expect(lemmas).toHaveLength(distinct.size);
    expect(new Set(manifest.lemmaIds).size).toBe(distinct.size);
    for (const id of manifest.lemmaIds) expect(id).toMatch(/^l:/);
    for (let i = 1; i < lemmas.length; i++) expect(lemmas[i - 1].freq).toBeGreaterThanOrEqual(lemmas[i].freq);
    expect(manifest.lemmaFreq).toEqual(lemmas.map((l) => l.freq));
  });

  it('deckLemmas, cardCount and the deck files agree', () => {
    for (const s of manifest.services)
      for (const d of s.decks) {
        const file = deckData.get(d.id)!;
        expect(file.cards.map((c) => c.i), d.id).toEqual(manifest.deckLemmas[d.id]);
        expect(d.cardCount, d.id).toBe(file.cards.length);
        expect(d.prayers, d.id).toEqual(file.prayers);
        expect(file.serviceId).toBe(s.id);
        expect(d.cardCount, d.id).toBeGreaterThanOrEqual(130);
      }
  });
});

describe('compact data shape', () => {
  it('contains no ref, aliases, type or long fields', () => {
    for (const l of lemmas) for (const k of Object.keys(l)) expect(['he', 'en', 'root', 'pos', 'notes', 'freq', 'forms']).toContain(k);
    for (const d of deckData.values())
      for (const c of d.cards) for (const k of Object.keys(c)) expect(['i', 'o', 'p', 'f', 'c']).toContain(k);
  });

  it('keeps deck cards consistent', () => {
    for (const [id, d] of deckData) {
      expect(d.cards.map((c) => c.o), id).toEqual(d.cards.map((_, n) => n));
      expect(new Set(d.cards.map((c) => c.i)).size, id).toBe(d.cards.length);
      for (const c of d.cards) {
        expect(c.i).toBeLessThan(lemmas.length);
        expect(d.prayers[c.p], id).toBeTruthy();
        if (c.c) expect(c.c[3] === -1 || c.c[3] < d.lines.length).toBe(true);
        if (c.f) expect(c.f.length > 1 || wordKey(c.f[0]) !== wordKey(lemmas[c.i].he)).toBe(true);
      }
      expect(new Set(d.lines).size, id).toBe(d.lines.length);
    }
  });

  it('hydrates into the UI card shape', () => {
    const card = decks.get('shacharit-preparatory')!.cards[0];
    expect(Object.keys(card).filter((k) => ['type', 'ref', 'aliases', 'long'].includes(k))).toEqual([]);
    expect(card).toMatchObject({ order: 0, id: expect.stringMatching(/^l:/) });
    expect(card.forms?.length).toBeGreaterThan(0);
    expect(card.ctx?.word).toBeTruthy();
  });
});

describe('content', () => {
  it('every lemma has niqqud, a gloss and no tag in its Hebrew', () => {
    for (const l of lemmas) {
      expect(hasNiqqud(l.he), l.he).toBe(true);
      expect(l.he).not.toContain('#');
      expect(l.en.trim(), l.he).not.toBe('');
      expect(l.he + l.en).not.toMatch(/[<>\uFFFD]|&\w+;/);
    }
  });

  it('every non-excluded corpus form has a form gloss', () => {
    const lines = readFileSync(join(DATA, '../../scripts/lemmas/lemma_map.tsv'), 'utf8').split(/\r?\n/);
    let n = 0;
    for (const line of lines) {
      if (!line.trim() || line.startsWith('#')) continue;
      const [form, lemma] = line.split('\t').map((s) => s.trim());
      if (lemma === '-') continue;
      n++;
      expect(glosses[wordKey(surfaceOf(form))], form).toBeTruthy();
    }
    expect(Object.keys(glosses)).toHaveLength(n);
  });

  it('shows no Name of God anywhere', () => {
    const items = lemmas.map((l, i) => ({ id: manifest.lemmaIds[i], he: l.he, en: l.en, forms: l.forms }));
    for (const d of decks.values()) for (const c of d.cards) items.push({ id: c.id, he: c.he, en: c.en, forms: c.forms ?? [] });
    for (const [k, en] of Object.entries(glosses)) items.push({ id: k, he: '', en, forms: [] });
    expect(divineProblems(items)).toEqual([]);
  });

  it('shares a lemma between decks under one id', () => {
    for (const he of ['לָתֵת', 'לִשְׁמֹר']) {
      const idx = lemmas.findIndex((l, i) => wordKey(l.he) === wordKey(he) && !manifest.lemmaIds[i].includes('#'));
      expect(idx, he).toBeGreaterThanOrEqual(0);
      const inDecks = Object.entries(manifest.deckLemmas).filter(([, ls]) => ls.includes(idx));
      expect(inDecks.length, he).toBeGreaterThanOrEqual(2);
      for (const [id] of inDecks) expect(decks.get(id)!.cards.find((c) => wordKey(c.he) === wordKey(he) && !c.id.includes('#'))!.id).toBe(manifest.lemmaIds[idx]);
    }
  });
});

describe('legacy aliases', () => {
  it('point legacy ids at existing lemma ids', () => {
    const ids = new Set(manifest.lemmaIds);
    const entries = Object.entries(aliases);
    expect(entries.length).toBeGreaterThan(5000);
    for (const [legacy, id] of entries) {
      expect(legacy).toMatch(/^[wv]:/);
      expect(ids.has(id), legacy).toBe(true);
    }
  });
});

describe('catalog counts without loading decks', () => {
  it('match the counts from hydrated decks for a seeded progress map', () => {
    const cat = buildCatalog();
    const today = '2026-06-10';
    const progress = new Map<string, { due: string; suspended?: boolean }>();
    manifest.lemmaIds.forEach((id, i) => {
      if (i % 7 === 0) progress.set(id, { due: '2026-06-01' });
      else if (i % 11 === 0) progress.set(id, { due: '2026-07-01' });
      else if (i % 13 === 0) progress.set(id, { due: today, suspended: true });
    });
    for (const [id, deck] of decks) {
      expect(countCards(cat.queue(id), progress, today), id).toEqual(countCards(deck.cards, progress, today));
      expect(cat.queue(id).map((c) => c.id)).toEqual(deck.cards.map((c) => c.id));
    }
    const all = cat.items();
    expect(all).toHaveLength(manifest.lemmaIds.length);
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
    for (let i = 1; i < all.length; i++) expect(all[i - 1].order).toBeLessThan(all[i].order);
  });
});
