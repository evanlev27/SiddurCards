export type CardType = 'phrase' | 'vocab';

export interface Card {
  id: string;
  type: CardType;
  he: string;
  en: string;
  prayer: string;
  ref?: string;
  order: number;
  root?: string;
  partOfSpeech?: string;
  notes?: string;
  long?: boolean;
  freq?: number;
  ctx?: { before: string; after: string; en?: string; word?: string };
  forms?: string[];
  aliases?: string[];
}

export interface DeckFile {
  id: string;
  serviceId: string;
  title: string;
  prayers: string[];
  cards: Card[];
}

export interface Manifest {
  generatedAt: string;
  source: string;
  totalUniqueWords: number;
  services: {
    id: string;
    title: string;
    decks: { id: string; title: string; phraseCount: number; vocabCount: number; prayers: string[] }[];
  }[];
}
