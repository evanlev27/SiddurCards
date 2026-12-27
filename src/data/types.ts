/** Card as the UI sees it (built-in cards are hydrated from the compact generated files). */
export interface Card {
  id: string;
  he: string;
  en: string;
  prayer: string;
  order: number;
  root?: string;
  partOfSpeech?: string;
  notes?: string;
  freq?: number;
  forms?: string[];
  ctx?: { before: string; word: string; after: string; en?: string };
}

export interface DeckFile {
  id: string;
  serviceId: string;
  title: string;
  prayers: string[];
  cards: Card[];
}

// ---- generated files (see scripts/build_siddur_decks.ts)

/** lemmas.json: one entry per lemma, aligned with Manifest.lemmaIds. */
export interface LemmaData {
  he: string;
  en: string;
  root?: string;
  pos?: string;
  notes?: string;
  freq: number;
  /** every corpus form of the lemma, first-occurrence order */
  forms: string[];
}

/** decks/<id>.json card: i lemma index, o order, p prayer index, f forms in this deck, c [before, word, after, line index] */
export interface DeckCardData {
  i: number;
  o: number;
  p: number;
  f?: string[];
  c?: [string, string, string, number];
}

export interface DeckData {
  id: string;
  serviceId: string;
  title: string;
  prayers: string[];
  /** distinct English segments referenced by DeckCardData.c */
  lines: string[];
  cards: DeckCardData[];
}

export interface Manifest {
  generatedAt: string;
  source: string;
  totalUniqueWords: number;
  /** lemma card ids; the index is the lemma index used everywhere else */
  lemmaIds: string[];
  /** corpus frequency of each lemma (same indices as lemmaIds) */
  lemmaFreq: number[];
  /** deck id -> lemma indices in first-occurrence order */
  deckLemmas: Record<string, number[]>;
  services: {
    id: string;
    title: string;
    decks: { id: string; title: string; prayers: string[]; cardCount: number }[];
  }[];
}

/** form_glosses.json: wordKey(form) -> English gloss */
export type FormGlosses = Record<string, string>;
