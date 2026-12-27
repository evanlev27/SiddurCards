import { beforeEach, describe, expect, it, vi } from 'vitest';

const playClip = vi.fn<(url: string, rate?: number) => Promise<boolean>>();
vi.mock('./clips', () => ({ playClip: (u: string, r?: number) => playClip(u, r), clipUrl: (l: string, f: string) => `/audio/${l}/${f}` }));

const spoken: { text: string }[] = [];

beforeEach(() => {
  vi.resetModules();
  playClip.mockReset();
  spoken.length = 0;
  vi.stubGlobal('window', { speechSynthesis: { cancel: () => {}, speak: (u: { text: string }) => spoken.push(u), getVoices: () => [] } });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
});

const load = async () => (await import('./tts')).speak;
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('speak', () => {
  it('plays the recorded clip in recorded mode, at the saved rate', async () => {
    playClip.mockResolvedValue(true);
    (await load())('שָׁלוֹם', 'he', { clip: 'abc.mp3', source: 'recorded', rate: 0.8 });
    await flush();
    expect(playClip).toHaveBeenCalledWith('/audio/he/abc.mp3', 0.8);
    expect(spoken).toHaveLength(0);
  });

  it('defaults to recorded when a clip is given', async () => {
    playClip.mockResolvedValue(true);
    (await load())('hello', 'en', { clip: 'x.mp3' });
    await flush();
    expect(playClip).toHaveBeenCalledTimes(1);
  });

  it('falls back to device speech when the clip cannot be played', async () => {
    playClip.mockResolvedValue(false);
    (await load())('to walk', 'en', { clip: 'x.mp3', source: 'recorded' });
    await flush();
    expect(spoken.map((u) => u.text)).toEqual(['to walk']);
  });

  it('uses device speech when there is no clip (imported decks)', async () => {
    (await load())('hello', 'en', { source: 'recorded' });
    await flush();
    expect(playClip).not.toHaveBeenCalled();
    expect(spoken).toHaveLength(1);
  });

  it('uses device speech in device mode even if a clip exists', async () => {
    (await load())('hello', 'en', { clip: 'x.mp3', source: 'device' });
    await flush();
    expect(playClip).not.toHaveBeenCalled();
    expect(spoken).toHaveLength(1);
  });

  it('never sends a Name of God to device speech', async () => {
    (await load())('בָּרוּךְ אַתָּה יְהֹוָה', 'he', { source: 'device' });
    expect(spoken[0].text).not.toMatch(/יהוה/u);
    expect(spoken[0].text.normalize('NFD')).toContain('הַשֵּׁם'.normalize('NFD'));
  });
});
