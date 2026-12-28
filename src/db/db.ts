import Dexie, { type EntityTable } from 'dexie';
import type { Card } from '../data/types';
import type { QueueOrder } from '../lib/queue';
import type { CardProgress, Rating } from '../lib/sm2';
import type { DailyStat } from '../lib/streak';

export interface ReviewLogEntry {
  id?: number;
  cardId: string;
  rating: Rating;
  ts: number;
  dayKey: string;
}

export type DayStat = DailyStat & { newCards?: number };

export interface Settings {
  dailyGoal: number;
  newPerDay: number;
  defaultOrder: QueueOrder;
  showNiqqud: boolean;
  direction: 'he-en' | 'en-he';
  /** which new cards enter a session first */
  newOrder: 'frequency' | 'siddur';
  studyStyle: 'cards' | 'quiz';
  /** Send only aggregate, anonymous usage events to help improve the app. */
  analyticsEnabled: boolean;
  lastBackupAt?: number;
  backupSnoozeUntil?: number;
  shabbatRest: boolean;
  yomTovRest: boolean;
  /** keeps one-day Yom Tov (Israel) */
  israel: boolean;
  tts: { heVoiceURI: string | null; enVoiceURI: string | null; rate: number; pitch: number; autoPlay: boolean; source: 'recorded' | 'device' };
}

export const DEFAULT_SETTINGS: Settings = {
  dailyGoal: 10,
  newPerDay: 20,
  defaultOrder: 'siddur',
  showNiqqud: true,
  direction: 'he-en',
  newOrder: 'frequency',
  studyStyle: 'cards',
  analyticsEnabled: false,
  shabbatRest: true,
  yomTovRest: true,
  israel: false,
  tts: { heVoiceURI: null, enVoiceURI: null, rate: 0.9, pitch: 1, autoPlay: false, source: 'recorded' },
};

export interface CustomDeck {
  id: string;
  title: string;
  createdAt: number;
}
export type CustomCard = Card & { deckId: string };

export class SiddurDB extends Dexie {
  progress!: EntityTable<CardProgress, 'cardId'>;
  reviewLog!: EntityTable<ReviewLogEntry, 'id'>;
  dailyStats!: EntityTable<DayStat, 'dayKey'>;
  settings!: EntityTable<{ key: string; value: unknown }, 'key'>;
  customDecks!: EntityTable<CustomDeck, 'id'>;
  customCards!: EntityTable<CustomCard, 'id'>;

  constructor(name = 'siddurcards') {
    super(name);
    this.version(1).stores({
      progress: 'cardId, due',
      reviewLog: '++id, cardId, dayKey, ts',
      dailyStats: 'dayKey',
      settings: 'key',
      customDecks: 'id',
      customCards: 'id, deckId',
    });
  }
}

export let db = new SiddurDB();

/** Test hook: swap the active database instance. */
export function setDb(next: SiddurDB) {
  db = next;
}
