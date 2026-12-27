import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { loadAudioIndex, type AudioIndex } from './data/audio';
import { useCatalog } from './catalog';
import { loadDeck, loadFormGlosses, loadLemmas } from './data';
import type { DeckFile, FormGlosses, LemmaData } from './data/types';
import { db } from './db/db';
import { getKeptDays, getProgressMap, getTodayStat, useSettings } from './db/repo';
import { countCards, studyCount, type Counts } from './lib/counts';
import { dayKey } from './lib/dates';
import { currentStreak, longestStreak, restRules, type StreakOpts } from './lib/streak';
import type { CardProgress } from './lib/sm2';
import { ttsSupported, voiceLang } from './lib/tts';

export { useCatalog };

/** A deck with its cards (built-in decks load their file on demand). undefined while loading, null if unknown. */
export function useDeck(deckId: string): DeckFile | null | undefined {
  const cat = useCatalog();
  const [state, setState] = useState<{ key: string; deck: DeckFile | null } | null>(null);
  useEffect(() => {
    if (!cat) return;
    let live = true;
    void loadDeck(cat, deckId).then((deck) => live && setState({ key: deckId, deck }));
    return () => {
      live = false;
    };
  }, [cat, deckId]);
  return state?.key === deckId ? state.deck : undefined;
}

export function useFormGlosses(): FormGlosses | null {
  const [glosses, setGlosses] = useState<FormGlosses | null>(null);
  useEffect(() => {
    void loadFormGlosses().then(setGlosses);
  }, []);
  return glosses;
}

export function useLemmas(): LemmaData[] | null {
  const [lemmas, setLemmas] = useState<LemmaData[] | null>(null);
  useEffect(() => {
    void loadLemmas().then(setLemmas);
  }, []);
  return lemmas;
}

const EMPTY = new Map<string, CardProgress>();

export const useProgress = (): Map<string, CardProgress> => useLiveQuery(getProgressMap, [], EMPTY);
const NO_DAYS: string[] = [];
export const useKeptDays = (): string[] => useLiveQuery(getKeptDays, [], NO_DAYS);

/** Streak numbers and calendar options for the current settings (rest days). */
export function useStreak() {
  const { shabbatRest, yomTovRest, israel } = useSettings();
  const kept = useKeptDays();
  const today = dayKey();
  const opts = useMemo<StreakOpts>(() => restRules({ shabbatRest, yomTovRest, israel }), [shabbatRest, yomTovRest, israel]);
  return { kept, opts, today, current: currentStreak(kept, today, opts), longest: longestStreak(kept, opts) };
}
export const useReviewCount = (): number => useLiveQuery(() => db.reviewLog.count(), [], 0);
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
    const counts = countCards(cat.items(), progress, dayKey());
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

export function useAudioIndex(): AudioIndex | null {
  const [idx, setIdx] = useState<AudioIndex | null>(null);
  useEffect(() => {
    let live = true;
    void loadAudioIndex().then((i) => live && setIdx(i));
    return () => {
      live = false;
    };
  }, []);
  return idx;
}

export function useVoiceAvailability(): { he: boolean; en: boolean } {
  const { voices } = useVoices();
  return useMemo(() => ({ he: voices.some((v) => voiceLang(v) === 'he'), en: voices.some((v) => voiceLang(v) === 'en') }), [voices]);
}
