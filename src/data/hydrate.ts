import type { Card, DeckData, DeckFile, LemmaData } from './types';

/** Expands a compact deck file into the cards the UI works with. */
export function hydrateDeck(data: DeckData, lemmas: LemmaData[], lemmaIds: string[]): DeckFile {
  const cards = data.cards.map((c): Card => {
    const l = lemmas[c.i];
    const card: Card = { id: lemmaIds[c.i], he: l.he, en: l.en, prayer: data.prayers[c.p], order: c.o, freq: l.freq, forms: c.f ?? [l.he] };
    if (l.root) card.root = l.root;
    if (l.pos) card.partOfSpeech = l.pos;
    if (l.notes) card.notes = l.notes;
    if (c.c) {
      const [before, word, after, line] = c.c;
      card.ctx = { before, word, after, ...(line >= 0 ? { en: data.lines[line] } : {}) };
    }
    return card;
  });
  return { id: data.id, serviceId: data.serviceId, title: data.title, prayers: data.prayers, cards };
}

/** A lemma as a standalone card (no deck context). */
export function lemmaCard(i: number, lemmas: LemmaData[], lemmaIds: string[]): Card {
  const l = lemmas[i];
  const card: Card = { id: lemmaIds[i], he: l.he, en: l.en, prayer: '', order: i, freq: l.freq, forms: l.forms };
  if (l.root) card.root = l.root;
  if (l.pos) card.partOfSpeech = l.pos;
  if (l.notes) card.notes = l.notes;
  return card;
}
