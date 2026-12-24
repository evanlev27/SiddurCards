import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { buildCatalog, collectCards, loadAllDecks, type Catalog } from './data';
import type { DeckFile } from './data/types';
import { db } from './db/db';
import { getMetDays, getProgressMap, getTodayStat, toDeckCards, useSettings } from './db/repo';
import { countCards, studyCount, type Counts } from './lib/counts';
import { dayKey } from './lib/dates';
import type { CardProgress } from './lib/sm2';
import { ttsSupported, voiceLang } from './lib/tts';

export function useCatalog(): Catalog | null {
  const [builtIn, setBuiltIn] = useState<DeckFile[] | null>(null);
  const decks = useLiveQuery(() => db.customDecks.toArray().then((d) => d.sort((a, b) => a.createdAt - b.createdAt)), []);
  const cards = useLiveQuery(() => db.customCards.toArray(), []);
  useEffect(() => {
    void loadAllDecks().then(setBuiltIn);
  }, []);
  return useMemo(() => {
    if (!builtIn || !decks || !cards) return null;
    const custom = decks.map((d) => ({ id: d.id, title: d.title, cards: toDeckCards(cards.filter((c) => c.deckId === d.id)) }));
    return buildCatalog(builtIn, custom);
  }, [builtIn, decks, cards]);
}

const EMPTY = new Map<string, CardProgress>();

export const useProgress = (): Map<string, CardProgress> => useLiveQuery(getProgressMap, [], EMPTY);
export const useMetDays = (): string[] => useLiveQuery(getMetDays, [], []);
export const useTodayStat = () => useLiveQuery(() => getTodayStat(), []);

export function useNewLeft(): number {
  const settings = useSettings();
  const stat = useTodayStat();
  return Math.max(0, settings.newPerDay - (stat?.newCards ?? 0));
}

/** Study-queue size across all decks (what the "Study" tab starts). */
export function useStudyAll(): { counts: Counts; count: number } | null {
  const cat = useCatalog();
  const progress = useProgress();
  const newLeft = useNewLeft();
  return useMemo(() => {
    if (!cat) return null;
    const cards = collectCards(cat, [...cat.decks.values()]);
    const counts = countCards(cards, progress, dayKey());
    return { counts, count: studyCount(counts, newLeft) };
  }, [cat, progress, newLeft]);
}

export function useVoices(): { voices: SpeechSynthesisVoice[]; refresh: () => void } {
  const read = () => {
    if (!ttsSupported()) return [];
    const seen = new Set<string>();
    return window.speechSynthesis.getVoices().filter((v) => !seen.has(v.voiceURI) && seen.add(v.voiceURI));
  };
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(read);
  useEffect(() => {
    if (!ttsSupported()) return;
    const synth = window.speechSynthesis;
    const update = () => setVoices(read());
    update();
    synth.addEventListener('voiceschanged', update);
    const timers = [250, 1000, 3000].map((ms) => setTimeout(update, ms));
    return () => {
      synth.removeEventListener('voiceschanged', update);
      timers.forEach(clearTimeout);
    };
  }, []);
  return { voices, refresh: () => setVoices(read()) };
}

export function useVoiceAvailability(): { he: boolean; en: boolean } {
  const { voices } = useVoices();
  return useMemo(() => ({ he: voices.some((v) => voiceLang(v) === 'he'), en: voices.some((v) => voiceLang(v) === 'en') }), [voices]);
}
