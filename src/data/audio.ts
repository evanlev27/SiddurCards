export type AudioIndex = Record<string, { he?: string; en?: string }>;

let index: Promise<AudioIndex> | null = null;

/** card id -> recorded clip file names; loaded lazily so it stays out of the main chunk. */
export function loadAudioIndex(): Promise<AudioIndex> {
  index ??= import('./audio.json').then((m) => m.default as AudioIndex);
  return index;
}

export const allClipFiles = (idx: AudioIndex): { he: string[]; en: string[] } => ({
  he: [...new Set(Object.values(idx).flatMap((e) => (e.he ? [e.he] : [])))],
  en: [...new Set(Object.values(idx).flatMap((e) => (e.en ? [e.en] : [])))],
});
