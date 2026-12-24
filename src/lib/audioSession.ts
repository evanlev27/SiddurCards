/**
 * iOS routes Web Speech / Web Audio through the "ambient" session, which the ringer switch mutes.
 * Switching the page to a "playback" session (Audio Session API, or a looping silent <audio> as fallback) lets speech play.
 */

type AudioSessionType = 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';

declare global {
  interface Navigator {
    audioSession?: { type: AudioSessionType };
  }
}

let enabled = true;
let audio: HTMLAudioElement | null = null;
let unlockInstalled = false;

function silentWavUrl(): string {
  const rate = 8000;
  const samples = rate / 2;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true); // byte rate (8-bit mono)
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, samples, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function createSilentAudio(): HTMLAudioElement {
  const el = new Audio();
  el.src = silentWavUrl();
  el.loop = true;
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') audio?.pause();
  });
  return el;
}

/** Idempotent and safe to call from any user-gesture handler. Never throws. */
export function ensurePlaybackAudio(): void {
  try {
    if (!enabled || typeof window === 'undefined') return;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audio ??= createSilentAudio();
    if (audio.paused) void Promise.resolve(audio.play()).catch(() => {});
  } catch {
    /* audio is best-effort */
  }
}

/** Settings switch: when off, stops the silent element and returns the session to the default. */
export function setPlaybackAudioEnabled(on: boolean): void {
  enabled = on;
  if (on) return;
  try {
    audio?.pause();
    if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'auto';
  } catch {
    /* ignore */
  }
}

/** Calls ensurePlaybackAudio on the first tap anywhere, so later auto-played speech is already unlocked. */
export function installAudioUnlock(): void {
  try {
    if (unlockInstalled || typeof document === 'undefined') return;
    unlockInstalled = true;
    const events = ['pointerdown', 'touchend'];
    const handler = () => {
      if (!enabled) return;
      ensurePlaybackAudio();
      events.forEach((e) => document.removeEventListener(e, handler, true));
    };
    events.forEach((e) => document.addEventListener(e, handler, true));
  } catch {
    /* ignore */
  }
}
