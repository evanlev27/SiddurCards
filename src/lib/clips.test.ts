import { beforeEach, describe, expect, it, vi } from 'vitest';

class FakeAudio {
  static instances: FakeAudio[] = [];
  src = '';
  loop = false;
  preload = '';
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preservesPitch = false;
  plays: string[] = [];
  attrs: Record<string, string> = {};
  constructor() {
    FakeAudio.instances.push(this);
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  play() {
    this.plays.push(this.src);
    return Promise.resolve();
  }
  pause() {}
}

let store: Map<string, Blob>;
let fetchCount: number;
let fetchOk: boolean;
let blobCounter: number;
let revoked: string[];

beforeEach(() => {
  vi.resetModules();
  FakeAudio.instances = [];
  store = new Map();
  fetchCount = 0;
  fetchOk = true;
  blobCounter = 0;
  revoked = [];
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('location', { href: 'http://localhost/' });
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (u: string) => (store.has(u) ? new Response(store.get(u)) : undefined),
      put: async (u: string, r: Response) => void store.set(u, await r.blob()),
      keys: async () => [...store.keys()].map((u) => ({ url: `http://localhost${u}` })),
    }),
  });
  vi.stubGlobal('fetch', async () => {
    fetchCount++;
    return fetchOk ? new Response(new Blob(['mp3-bytes'])) : new Response('nope', { status: 404 });
  });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:clip-${++blobCounter}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => void revoked.push(u));
});

const load = () => import('./clips');

describe('playClip', () => {
  it('plays through one shared inline audio element from a blob URL at the requested rate', async () => {
    const { playClip } = await load();
    expect(await playClip('/audio/he/a.mp3', 0.8)).toBe(true);
    const a = FakeAudio.instances[0];
    expect(FakeAudio.instances).toHaveLength(1);
    expect(a.attrs.playsinline).toBe('');
    expect(a.src).toBe('blob:clip-1');
    expect(a.playbackRate).toBe(0.8);
    expect(a.defaultPlaybackRate).toBe(0.8);
    expect(a.preservesPitch).toBe(true);
    expect(a.plays.at(-1)).toBe('blob:clip-1');
  });

  it('reuses the element, revokes the previous blob URL and serves repeats from the cache', async () => {
    const { playClip } = await load();
    await playClip('/audio/he/a.mp3');
    await playClip('/audio/he/a.mp3');
    await playClip('/audio/en/b.mp3');
    expect(FakeAudio.instances).toHaveLength(1);
    expect(fetchCount).toBe(2);
    expect(revoked).toEqual(['blob:clip-1', 'blob:clip-2']);
  });

  it('resolves false when the clip cannot be fetched', async () => {
    fetchOk = false;
    const { playClip } = await load();
    expect(await playClip('/audio/he/missing.mp3')).toBe(false);
  });
});

describe('downloadClips', () => {
  it('fetches only missing clips and reports progress', async () => {
    const { downloadClips, cachedClipCount } = await load();
    store.set('/audio/he/a.mp3', new Blob(['x']));
    const urls = ['/audio/he/a.mp3', '/audio/he/b.mp3', '/audio/en/c.mp3'];
    expect(await cachedClipCount(urls)).toBe(1);
    const seen: number[] = [];
    await downloadClips(urls, (p) => seen.push(p.done));
    expect(fetchCount).toBe(2);
    expect(seen.at(-1)).toBe(3);
    expect(await cachedClipCount(urls)).toBe(3);
  });
});
