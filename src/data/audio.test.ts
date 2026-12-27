import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildClipList, clipFileName, EN_VOICE, FORBIDDEN_EN, HE_VOICE } from '../../scripts/audio_lib';
import { isForbiddenWord } from '../lib/hebrew';
import type { LemmaData, Manifest } from './types';

const ROOT = join(__dirname, '../..');
const manifest = JSON.parse(readFileSync(join(__dirname, 'manifest.json'), 'utf8')) as Manifest;
const lemmas = JSON.parse(readFileSync(join(__dirname, 'lemmas.json'), 'utf8')) as LemmaData[];
const cards = lemmas.map((l, i) => ({ id: manifest.lemmaIds[i], he: l.he, en: l.en }));
const decks = [{ cards }];
const index = JSON.parse(readFileSync(join(__dirname, 'audio.json'), 'utf8')) as Record<string, { he?: string; en?: string }>;
// the same list `npm run audio:list` writes to the (git-ignored) scripts/audio/clips.json
const fresh = buildClipList(decks);
const clips = fresh.clips;

describe('clip naming', () => {
  it('is deterministic, 16 hex + .mp3, and depends on voice and text', () => {
    const a = clipFileName(HE_VOICE, 'שָׁלוֹם');
    expect(a).toMatch(/^[0-9a-f]{16}\.mp3$/);
    expect(clipFileName(HE_VOICE, 'שָׁלוֹם')).toBe(a);
    expect(clipFileName(EN_VOICE, 'שָׁלוֹם')).not.toBe(a);
    expect(clipFileName(HE_VOICE, 'שלום')).not.toBe(a);
  });
});

describe('audio index', () => {
  it('covers every built-in card with Hebrew and English clips, plus previews', () => {
    for (const c of cards) {
      expect(index[c.id]?.he, c.id).toMatch(/\.mp3$/);
      expect(index[c.id]?.en, c.id).toMatch(/\.mp3$/);
    }
    expect(index['preview-he']?.he).toBeTruthy();
    expect(index['preview-en']?.en).toBeTruthy();
  });

  it('is in sync with the decks (re-run npm run audio:list if this fails)', () => {
    expect(fresh.problems).toEqual([]);
    expect(fresh.index).toEqual(index);
    expect(clips.length).toBeGreaterThan(4000);
    expect(new Set(clips.map((c) => c.file)).size).toBe(clips.length);
  });

  it('has no forbidden text in any clip', () => {
    for (const c of clips) {
      if (c.lang === 'he') for (const t of c.text.split(/[\s\u05BE]+/)) expect(isForbiddenWord(t), c.text).toBe(false);
      else expect(FORBIDDEN_EN.test(c.text), c.text).toBe(false);
      expect(c.file, c.text).toBe(clipFileName(c.voice, c.text));
    }
  });

  it('has an mp3 on disk for every clip', () => {
    const missing = clips.filter((c) => !existsSync(join(ROOT, 'public/audio', c.lang, c.file)));
    expect(missing.length, `${missing.length} missing, e.g. ${missing[0]?.file}`).toBe(0);
  });
});
