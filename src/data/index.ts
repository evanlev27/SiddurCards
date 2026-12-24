import manifestJson from './manifest.json';
import type { Card, DeckFile, Manifest } from './types';

export const manifest = manifestJson as Manifest;

const loaders = import.meta.glob<DeckFile>('./decks/*.json', { import: 'default' });
let allDecks: Promise<DeckFile[]> | null = null;

export function loadAllDecks(): Promise<DeckFile[]> {
  allDecks ??= Promise.all(
    manifest.services.flatMap((s) => s.decks.map((d) => loaders[`./decks/${d.id}.json`]())),
  );
  return allDecks;
}

export interface CustomDeckInput {
  id: string;
  title: string;
  cards: Card[];
}

export interface Catalog {
  services: { id: string; title: string; decks: DeckFile[] }[];
  decks: Map<string, DeckFile>;
  deckOrder: Map<string, number>;
  serviceOrder: Map<string, number>;
}

export function buildCatalog(builtIn: DeckFile[], custom: CustomDeckInput[] = []): Catalog {
  const services = manifest.services.map((s) => ({
    id: s.id,
    title: s.title,
    decks: s.decks.map((d) => builtIn.find((x) => x.id === d.id)!).filter(Boolean),
  }));
  if (custom.length) {
    services.push({
      id: 'custom',
      title: 'My Decks',
      decks: custom.map((c) => ({ id: c.id, serviceId: 'custom', title: c.title, prayers: [c.title], cards: c.cards })),
    });
  }
  const decks = new Map<string, DeckFile>();
  const deckOrder = new Map<string, number>();
  const serviceOrder = new Map<string, number>();
  services.forEach((s, si) => {
    serviceOrder.set(s.id, si);
    s.decks.forEach((d, di) => {
      decks.set(d.id, d);
      deckOrder.set(d.id, di);
    });
  });
  return { services, decks, deckOrder, serviceOrder };
}

export const globalOrder = (cat: Catalog, deck: DeckFile, card: Card): number =>
  (cat.serviceOrder.get(deck.serviceId) ?? 0) * 1e6 + (cat.deckOrder.get(deck.id) ?? 0) * 1e4 + card.order;

export interface StudyCard extends Card {
  deckId: string;
  deckTitle: string;
  global: number;
}

/** Flattened cards for the given decks in siddur order; shared ids (vocab) appear once. */
export function collectCards(cat: Catalog, decks: DeckFile[]): StudyCard[] {
  const seen = new Set<string>();
  const out: StudyCard[] = [];
  for (const d of decks) {
    for (const c of d.cards) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push({ ...c, deckId: d.id, deckTitle: d.title, global: globalOrder(cat, d, c) });
    }
  }
  return out.sort((a, b) => a.global - b.global);
}
