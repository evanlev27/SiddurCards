import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasNiqqud } from '../lib/hebrew';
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
      expect(c.id, c.id).toMatch(/^[wv]:/);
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

  it('data is complete: 6059 unique words, every deck well populated', () => {
    expect(manifest.totalUniqueWords).toBe(6059);
    for (const [id, f] of decks) expect(f.cards.length, id).toBeGreaterThanOrEqual(id === 'berachot-common' ? 20 : 50);
    for (const c of allCards) {
      expect(c.en.trim(), c.id).not.toBe('');
      expect(hasNiqqud(c.he), c.id).toBe(true);
    }
  });

  it('curated ids are present', () => {
    const ids = new Set(allCards.map((c) => c.id));
    for (const id of ['v:modeh', 'v:shema', 'v:baruch']) expect(ids.has(id), id).toBe(true);
  });
});
