import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { buildCatalog, type Catalog } from './data';
import { db } from './db/db';
import { toDeckCards } from './db/repo';

const CatalogContext = createContext<Catalog | null>(null);

/** The deck/card index, built once: static manifest + the user's imported decks (live). */
export function CatalogProvider({ children }: { children: ReactNode }) {
  const decks = useLiveQuery(() => db.customDecks.toArray().then((d) => d.sort((a, b) => a.createdAt - b.createdAt)), []);
  const cards = useLiveQuery(() => db.customCards.toArray(), []);
  const catalog = useMemo(() => {
    if (!decks || !cards) return null;
    return buildCatalog(decks.map((d) => ({ id: d.id, title: d.title, cards: toDeckCards(cards.filter((c) => c.deckId === d.id)) })));
  }, [decks, cards]);
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export const useCatalog = (): Catalog | null => useContext(CatalogContext);
