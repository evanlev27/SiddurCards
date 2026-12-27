import manifestJson from './manifest.json';
import { hydrateDeck } from './hydrate';
import type { Card, DeckData, DeckFile, FormGlosses, LemmaData, Manifest } from './types';
import type { QueueCard } from '../lib/queue';

export const manifest = manifestJson as Manifest;

// ---------- lazy files

const deckLoaders = import.meta.glob<DeckData>('./decks/*.json', { import: 'default' });
let lemmaFile: Promise<LemmaData[]> | null = null;
let glossFile: Promise<FormGlosses> | null = null;
const deckCache = new Map<string, Promise<DeckFile>>();

export const loadLemmas = (): Promise<LemmaData[]> => (lemmaFile ??= import('./lemmas.json').then((m) => m.default as LemmaData[]));
export const loadFormGlosses = (): Promise<FormGlosses> => (glossFile ??= import('./form_glosses.json').then((m) => m.default as FormGlosses));

/** A built-in deck with its cards hydrated from the compact files (cached). */
export function loadBuiltInDeck(id: string): Promise<DeckFile> {
  let p = deckCache.get(id);
  if (!p) {
    const load = deckLoaders[`./decks/${id}.json`];
    if (!load) return Promise.reject(new Error(`Unknown deck ${id}`));
    p = Promise.all([load(), loadLemmas()]).then(([d, l]) => hydrateDeck(d, l, manifest.lemmaIds));
    deckCache.set(id, p);
  }
  return p;
}

// ---------- catalog (manifest-level index; no deck files needed)

export interface CustomDeckInput {
  id: string;
  title: string;
  cards: Card[];
}

export interface DeckInfo {
  id: string;
  serviceId: string;
  title: string;
  prayers: string[];
  cardCount: number;
  custom: boolean;
}

export interface QueueItem extends QueueCard {
  deckId: string;
}

export interface Catalog {
  services: { id: string; title: string; decks: DeckInfo[] }[];
  decks: Map<string, DeckInfo>;
  /** cards of imported decks (built-in decks are loaded on demand) */
  customCards: Map<string, Card[]>;
  /** a deck's card ids in deck order, without loading the deck */
  queue(deckId: string): QueueCard[];
  /** cards of the given decks (default: all) in siddur order, shared lemmas once (first deck wins) */
  items(deckIds?: string[]): QueueItem[];
  /** every card id in the catalog */
  allIds(): Set<string>;
}

export function buildCatalog(custom: CustomDeckInput[] = []): Catalog {
  const services: Catalog['services'] = manifest.services.map((s) => ({
    id: s.id,
    title: s.title,
    decks: s.decks.map((d) => ({ ...d, serviceId: s.id, custom: false })),
  }));
  const customCards = new Map(custom.map((c) => [c.id, c.cards]));
  if (custom.length)
    services.push({
      id: 'custom',
      title: 'My Decks',
      decks: custom.map((c) => ({ id: c.id, serviceId: 'custom', title: c.title, prayers: [c.title], cardCount: c.cards.length, custom: true })),
    });
  const decks = new Map<string, DeckInfo>();
  const position = new Map<string, number>();
  services.forEach((s, si) =>
    s.decks.forEach((d, di) => {
      decks.set(d.id, d);
      position.set(d.id, si * 1e6 + di * 1e4);
    }),
  );

  const queues = new Map<string, QueueCard[]>();
  const queue = (deckId: string): QueueCard[] => {
    let q = queues.get(deckId);
    if (!q) {
      const custom = customCards.get(deckId);
      q = custom
        ? custom.map((c) => ({ id: c.id, order: c.order, freq: 0 }))
        : (manifest.deckLemmas[deckId] ?? []).map((li, order) => ({ id: manifest.lemmaIds[li], order, freq: manifest.lemmaFreq[li] }));
      queues.set(deckId, q);
    }
    return q;
  };

  const itemCache = new Map<string, QueueItem[]>();
  const items = (deckIds?: string[]): QueueItem[] => {
    const ids = deckIds ?? [...decks.keys()];
    const key = ids.join('|');
    let out = itemCache.get(key);
    if (!out) {
      const seen = new Set<string>();
      out = [];
      for (const deckId of ids)
        for (const c of queue(deckId)) {
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          out.push({ id: c.id, order: (position.get(deckId) ?? 0) + c.order, freq: c.freq, deckId });
        }
      out.sort((a, b) => a.order - b.order);
      itemCache.set(key, out);
    }
    return out;
  };

  let all: Set<string> | null = null;
  return { services, decks, customCards, queue, items, allIds: () => (all ??= new Set(items().map((i) => i.id))) };
}

export interface StudyCard extends Card {
  deckId: string;
  deckTitle: string;
  global: number;
}

/** A deck (built-in or imported) with cards, loading the built-in file when needed. */
export async function loadDeck(cat: Catalog, deckId: string): Promise<DeckFile | null> {
  const info = cat.decks.get(deckId);
  if (!info) return null;
  const custom = cat.customCards.get(deckId);
  if (custom) return { id: info.id, serviceId: info.serviceId, title: info.title, prayers: info.prayers, cards: custom };
  return loadBuiltInDeck(deckId);
}

/** Hydrates queue items into study cards, loading only the decks that contain them. */
export async function hydrateItems(cat: Catalog, items: QueueItem[]): Promise<Map<string, StudyCard>> {
  const deckIds = [...new Set(items.map((i) => i.deckId))];
  const decks = await Promise.all(deckIds.map((id) => loadDeck(cat, id)));
  const byDeck = new Map(decks.filter((d): d is DeckFile => !!d).map((d) => [d.id, new Map(d.cards.map((c) => [c.id, c]))]));
  const out = new Map<string, StudyCard>();
  for (const it of items) {
    const card = byDeck.get(it.deckId)?.get(it.id);
    if (card) out.set(it.id, { ...card, deckId: it.deckId, deckTitle: cat.decks.get(it.deckId)!.title, global: it.order });
  }
  return out;
}
