import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeAudio {
  static instances: FakeAudio[] = [];
  static rejectPlay = false;
  paused = true;
  loop = false;
  preload = '';
  src = '';
  attrs: Record<string, string> = {};
  plays = 0;
  constructor() {
    FakeAudio.instances.push(this);
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  play() {
    this.plays++;
    if (FakeAudio.rejectPlay) return Promise.reject(new Error('NotAllowedError'));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

let listeners: Record<string, ((e?: unknown) => void)[]>;
let doc: { visibilityState: string; addEventListener: (t: string, f: () => void) => void; removeEventListener: () => void };
let nav: { audioSession?: { type: string } };
let spoken: unknown[];

beforeEach(() => {
  vi.resetModules();
  FakeAudio.instances = [];
  FakeAudio.rejectPlay = false;
  listeners = {};
  spoken = [];
  doc = {
    visibilityState: 'visible',
    addEventListener: (t, f) => ((listeners[t] ??= []).push(f), undefined),
    removeEventListener: () => {},
  };
  nav = { audioSession: { type: 'auto' } };
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('window', { speechSynthesis: { cancel: () => {}, speak: (u: unknown) => spoken.push(u), getVoices: () => [] } });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
});

afterEach(() => vi.unstubAllGlobals());

const load = () => import('./audioSession');

describe('ensurePlaybackAudio', () => {
  it('sets the audio session type to playback when the API exists', async () => {
    const { ensurePlaybackAudio } = await load();
    ensurePlaybackAudio();
    expect(nav.audioSession!.type).toBe('playback');
  });

  it('creates one looping, inline, non-muted silent element however often it is called', async () => {
    const { ensurePlaybackAudio } = await load();
    ensurePlaybackAudio();
    ensurePlaybackAudio();
    ensurePlaybackAudio();
    expect(FakeAudio.instances).toHaveLength(1);
    const a = FakeAudio.instances[0];
    expect(a.loop).toBe(true);
    expect(a.attrs.playsinline).toBe('');
    expect(a.src).toMatch(/^blob:/);
    expect(a.plays).toBe(1);
    expect('muted' in a).toBe(false);
  });

  it('never throws when play() rejects, the API is missing, or there is no browser', async () => {
    FakeAudio.rejectPlay = true;
    delete nav.audioSession;
    const { ensurePlaybackAudio } = await load();
    expect(() => ensurePlaybackAudio()).not.toThrow();
    await Promise.resolve();
    vi.unstubAllGlobals();
    vi.resetModules();
    const fresh = await load();
    expect(() => fresh.ensurePlaybackAudio()).not.toThrow();
    expect(() => fresh.installAudioUnlock()).not.toThrow();
  });

  it('pauses when the page becomes hidden', async () => {
    const { ensurePlaybackAudio } = await load();
    ensurePlaybackAudio();
    doc.visibilityState = 'hidden';
    listeners.visibilitychange.forEach((f) => f());
    expect(FakeAudio.instances[0].paused).toBe(true);
    doc.visibilityState = 'visible';
    listeners.visibilitychange.forEach((f) => f());
    expect(FakeAudio.instances[0].paused).toBe(true);
    ensurePlaybackAudio();
    expect(FakeAudio.instances[0].paused).toBe(false);
  });

  it('is disabled by the setting, pausing audio and restoring the session type', async () => {
    const { ensurePlaybackAudio, setPlaybackAudioEnabled } = await load();
    ensurePlaybackAudio();
    setPlaybackAudioEnabled(false);
    expect(FakeAudio.instances[0].paused).toBe(true);
    expect(nav.audioSession!.type).toBe('auto');
    ensurePlaybackAudio();
    expect(FakeAudio.instances[0].plays).toBe(1);
    expect(nav.audioSession!.type).toBe('auto');
  });
});

describe('installAudioUnlock', () => {
  it('unlocks audio on the first tap only', async () => {
    const { installAudioUnlock } = await load();
    installAudioUnlock();
    installAudioUnlock();
    expect(listeners.pointerdown).toHaveLength(1);
    listeners.pointerdown[0]();
    expect(FakeAudio.instances).toHaveLength(1);
    expect(nav.audioSession!.type).toBe('playback');
  });
});

describe('speak', () => {
  it('ensures playback audio when the setting is on and not when it is off', async () => {
    const { speak } = await import('./tts');
    const { setPlaybackAudioEnabled } = await load();
    speak('hello', 'en');
    expect(FakeAudio.instances).toHaveLength(1);
    expect(FakeAudio.instances[0].plays).toBe(1);
    expect(spoken).toHaveLength(1);

    setPlaybackAudioEnabled(false);
    speak('again', 'en');
    expect(FakeAudio.instances[0].plays).toBe(1);
    expect(spoken).toHaveLength(2);
  });

  it('does not create audio when the setting is off from the start', async () => {
    const { speak } = await import('./tts');
    const { setPlaybackAudioEnabled } = await load();
    setPlaybackAudioEnabled(false);
    speak('x', 'en');
    expect(FakeAudio.instances).toHaveLength(0);
  });
});
