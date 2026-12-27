/**
 * Recorded speech clips (MP3). They are played through one shared <audio> element, which — unlike speechSynthesis —
 * is not muted by the iOS ringer switch. Clips live in Cache Storage (managed here, not by the service worker) and are
 * played from blob URLs, which avoids iOS Range-request problems with service-worker-served audio.
 */

export const CLIP_CACHE = 'audio-clips-v1';

export const clipUrl = (lang: 'he' | 'en', file: string): string => `${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}audio/${lang}/${file}`;

// 2 ms of silence; played once inside a user gesture so later programmatic plays on this element are allowed.
const SILENT_WAV =
  'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA';

let audio: HTMLAudioElement | null = null;
let blobUrl: string | null = null;
let unlocked = false;
let token = 0;

function element(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.setAttribute('playsinline', '');
    audio.preload = 'auto';
  }
  return audio;
}

/** Call from a user gesture. Idempotent; never throws. */
export function unlockClipAudio(): void {
  try {
    if (unlocked || typeof Audio === 'undefined') return;
    unlocked = true;
    const a = element();
    a.src = SILENT_WAV;
    void Promise.resolve(a.play()).catch(() => {});
  } catch {
    /* best effort */
  }
}

/** Unlocks the shared audio element on the first tap anywhere, so auto-played clips work later. */
export function installClipUnlock(): () => void {
  if (typeof document === 'undefined') return () => {};
  const events = ['pointerdown', 'touchend'];
  const handler = () => {
    unlockClipAudio();
    off();
  };
  const off = () => events.forEach((e) => document.removeEventListener(e, handler, true));
  events.forEach((e) => document.addEventListener(e, handler, true));
  return off;
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CLIP_CACHE);
  } catch {
    return null;
  }
}

async function clipBlob(url: string): Promise<Blob> {
  const cache = await openCache();
  const hit = await cache?.match(url);
  if (hit) return hit.blob();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`clip ${res.status}`);
  void cache?.put(url, res.clone()).catch(() => {});
  return res.blob();
}

/** Plays a clip; resolves false on any failure so the caller can fall back to device speech. */
export async function playClip(url: string, rate = 1): Promise<boolean> {
  const mine = ++token;
  try {
    if (typeof Audio === 'undefined') return false;
    unlockClipAudio();
    const blob = await clipBlob(url);
    if (mine !== token) return true;
    const a = element();
    const next = URL.createObjectURL(blob);
    a.pause();
    a.src = next;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = next;
    a.defaultPlaybackRate = rate;
    a.playbackRate = rate;
    a.preservesPitch = true;
    await a.play();
    return true;
  } catch {
    return false;
  }
}

export interface DownloadProgress {
  done: number;
  total: number;
  bytes: number;
}

export async function cachedClipCount(urls: string[]): Promise<number> {
  const cache = await openCache();
  if (!cache) return 0;
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  return urls.filter((u) => have.has(new URL(u, location.href).pathname)).length;
}

/** Fetches every missing clip into the cache (resumable: cached clips are skipped). */
export async function downloadClips(urls: string[], onProgress: (p: DownloadProgress) => void, signal?: AbortSignal): Promise<void> {
  const cache = await openCache();
  if (!cache) throw new Error('Offline storage is not available in this browser.');
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const todo = urls.filter((u) => !have.has(new URL(u, location.href).pathname));
  const progress: DownloadProgress = { done: urls.length - todo.length, total: urls.length, bytes: 0 };
  onProgress({ ...progress });
  let next = 0;
  const worker = async () => {
    while (next < todo.length && !signal?.aborted) {
      const url = todo[next++];
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.clone().blob();
      await cache.put(url, res);
      progress.done++;
      progress.bytes += blob.size;
      onProgress({ ...progress });
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}
