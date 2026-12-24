import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasNiqqud } from '../lib/hebrew';
import type { DeckFile, Manifest } from './types';

const DATA = __dirname;
const readJson = <T>(p: string): T => JSON.parse(readFileSync(join(DATA, p), 'utf8')) as T;

const EXPECTED: Record<string, string[]> = {
  shacharit: ['shacharit-preparatory', 'shacharit-pesukei', 'shacharit-shema', 'shacharit-amidah', 'shacharit-concluding'],
  mincha: ['mincha-ashrei', 'mincha-amidah', 'mincha-aleinu'],
  maariv: ['maariv-shema', 'maariv-amidah', 'maariv-aleinu'],
  berachot: ['berachot-birkat-hamazon', 'berachot-common'],
};

const manifest = readJson<Manifest>('manifest.json');
const decks = new Map<string, DeckFile>(
  manifest.services.flatMap((s) => s.decks.map((d) => [d.id, readJson<DeckFile>(`decks/${d.id}.json`)] as const)),
);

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
        expect(d.phraseCount).toBe(f.cards.filter((c) => c.type === 'phrase').length);
        expect(d.vocabCount).toBe(f.cards.filter((c) => c.type === 'vocab').length);
        expect(d.phraseCount).toBeGreaterThan(0);
      }
  });

  it('every card has niqqud, no HTML/entities, non-empty en', () => {
    for (const f of decks.values())
      for (const c of f.cards) {
        expect(hasNiqqud(c.he), c.id).toBe(true);
        expect(c.he + c.en, c.id).not.toMatch(/[<>\uFFFD]|&\w+;/);
        expect(c.en.trim(), c.id).not.toBe('');
      }
  });

  it('orders are 0..n-1 and ids unique within a deck', () => {
    for (const f of decks.values()) {
      expect(f.cards.map((c) => c.order)).toEqual(f.cards.map((_, i) => i));
      expect(new Set(f.cards.map((c) => c.id)).size).toBe(f.cards.length);
    }
  });

  it('phrase ids are globally unique', () => {
    const ids = [...decks.values()].flatMap((f) => f.cards.filter((c) => c.type === 'phrase').map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('vocab cards sit after their prayer in the expected decks', () => {
    const check = (deckId: string, prayer: string) => {
      const cards = decks.get(deckId)!.cards;
      const vocab = cards.filter((c) => c.type === 'vocab' && c.prayer === prayer);
      expect(vocab.length, `${deckId}/${prayer}`).toBeGreaterThan(0);
      const lastPhrase = Math.max(...cards.map((c, i) => (c.type === 'phrase' && c.prayer === prayer ? i : -1)));
      const firstVocab = cards.findIndex((c) => c.type === 'vocab' && c.prayer === prayer);
      expect(firstVocab).toBe(lastPhrase + 1);
    };
    check('shacharit-preparatory', 'Modeh Ani');
    check('shacharit-shema', 'Shema');
    check('shacharit-amidah', 'Patriarchs');
  });

  it('shared vocab ids repeat across decks with identical content', () => {
    const byId = new Map<string, string>();
    for (const f of decks.values())
      for (const c of f.cards.filter((x) => x.type === 'vocab')) {
        const sig = `${c.he}|${c.en}`;
        expect(byId.get(c.id) ?? sig).toBe(sig);
        byId.set(c.id, sig);
      }
  });
});
