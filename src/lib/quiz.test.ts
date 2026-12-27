import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildOptions, contentWords, firstGloss, pickDistractors, type QuizLemma } from './quiz';
import type { LemmaData, Manifest } from '../data/types';
import { wordKey } from './words';

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HEB = 'אבגדהוזחטיכלמנסעפצקרשת';
const heWord = (i: number) => `${HEB[i % 22]}${HEB[Math.floor(i / 22) % 22]}${HEB[Math.floor(i / 484) % 22]}\u05B8`;
const gloss = (i: number) => `w${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + (Math.floor(i / 26) % 26))}${String.fromCharCode(97 + (Math.floor(i / 676) % 26))}`.replace(/^w/, 'zz');
const pool: QuizLemma[] = Array.from({ length: 600 }, (_, i) => ({
  id: `l:${i}`,
  he: heWord(i),
  en: gloss(i),
  pos: i % 3 === 0 ? 'verb' : i % 3 === 1 ? 'noun' : 'adjective',
  freq: 1000 - i,
}));

describe('pickDistractors', () => {
  it('returns 3 distinct lemmas other than the answer', () => {
    const t = pool[10];
    const d = pickDistractors(t, pool, seeded(1));
    expect(d).toHaveLength(3);
    expect(new Set(d.map((x) => x.id)).size).toBe(3);
    expect(d.map((x) => x.id)).not.toContain(t.id);
  });

  it('prefers the same part of speech and a nearby frequency rank', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const t = pool[300];
      for (const d of pickDistractors(t, pool, seeded(seed))) {
        expect(d.pos).toBe(t.pos);
        expect(Math.abs(pool.indexOf(d) - 300)).toBeLessThanOrEqual(200);
      }
    }
  });

  it('is deterministic for a seed and varies across seeds', () => {
    const a = pickDistractors(pool[50], pool, seeded(7)).map((x) => x.id);
    expect(pickDistractors(pool[50], pool, seeded(7)).map((x) => x.id)).toEqual(a);
    const seen = new Set(Array.from({ length: 10 }, (_, s) => pickDistractors(pool[50], pool, seeded(s + 100)).map((x) => x.id).join()));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('never repeats the answer Hebrew word or main meaning', () => {
    const dup: QuizLemma[] = [
      { id: 'a', he: 'טוֹב', en: 'good; fine', pos: 'adjective', freq: 9 },
      { id: 'b', he: 'טוֹֽב', en: 'something else', pos: 'adjective', freq: 8 },
      { id: 'c', he: 'יָפֶה', en: 'Good; nice', pos: 'adjective', freq: 7 },
      { id: 'd', he: 'רַע', en: 'bad', pos: 'adjective', freq: 6 },
      { id: 'e', he: 'גָּדוֹל', en: 'bad; evil', pos: 'adjective', freq: 5 },
      { id: 'f', he: 'קָטָן', en: 'small', pos: 'adjective', freq: 4 },
      { id: 'g', he: 'חָדָשׁ', en: 'new', pos: 'adjective', freq: 3 },
    ];
    for (let seed = 1; seed <= 20; seed++) {
      const d = pickDistractors(dup[0], dup, seeded(seed));
      expect(d.map((x) => x.id)).not.toContain('b');
      expect(d.map((x) => x.id)).not.toContain('c');
      expect(new Set(d.map((x) => firstGloss(x.en))).size).toBe(d.length);
      expect(new Set(d.map((x) => wordKey(x.he))).size).toBe(d.length);
    }
  });

  it('falls back to other parts of speech and to small pools', () => {
    const lone: QuizLemma[] = [
      { id: 'x', he: 'אֶחָד', en: 'one', pos: 'num', freq: 5 },
      ...pool.slice(0, 5),
    ];
    expect(pickDistractors(lone[0], lone, seeded(3))).toHaveLength(3);
    expect(pickDistractors(pool[0], pool.slice(0, 2), seeded(3))).toHaveLength(1);
  });

  it('handles targets that are not in the pool (custom cards)', () => {
    const custom: QuizLemma = { id: 'c:my-words:1', he: 'חָבֵר', en: 'friend', freq: 0 };
    const d = pickDistractors(custom, pool, seeded(2));
    expect(d).toHaveLength(3);
  });
});

describe('buildOptions', () => {
  it('contains the answer exactly once among 4 shuffled options', () => {
    const positions = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const o = buildOptions(pool[20], pool, seeded(seed));
      expect(o).toHaveLength(4);
      expect(o.filter((x) => x.id === pool[20].id)).toHaveLength(1);
      positions.add(o.findIndex((x) => x.id === pool[20].id));
    }
    expect(positions.size).toBeGreaterThan(1);
  });
});

describe('contentWords', () => {
  it('drops parentheticals, stopwords and punctuation', () => {
    expect([...contentWords('blessed (Aramaic)')]).toEqual(['blessed']);
    expect([...contentWords('to be gracious; to favor')].sort()).toEqual(['favor', 'gracious']);
    expect([...contentWords('the king of the world')].sort()).toEqual(['king', 'world']);
    expect(contentWords('to be').size).toBe(0);
  });
});

describe('with the real lemmas', () => {
  const dataDir = join(__dirname, '../data');
  const manifest = JSON.parse(readFileSync(join(dataDir, 'manifest.json'), 'utf8')) as Manifest;
  const lemmas = JSON.parse(readFileSync(join(dataDir, 'lemmas.json'), 'utf8')) as LemmaData[];
  const real: QuizLemma[] = lemmas.map((l, i) => ({ id: manifest.lemmaIds[i], he: l.he, en: l.en, pos: l.pos, root: l.root, freq: l.freq }));
  const byHe = (he: string) => real.find((l) => wordKey(l.he) === wordKey(he))!;

  it('never offers other forms of "blessed" next to בָּרוּךְ', () => {
    const baruch = byHe('בָּרוּךְ');
    const banned = new Set(['בְּרִיךְ', 'מְבֹרָךְ', 'לְבָרֵךְ'].map((h) => byHe(h).id));
    expect(banned.size).toBe(3);
    for (let seed = 1; seed <= 200; seed++) {
      const options = buildOptions(baruch, real, seeded(seed));
      expect(options.filter((o) => banned.has(o.id))).toEqual([]);
      expect(options.map((o) => o.he)).not.toContain(byHe('לִבְרֹךְ').he);
    }
  });

  it('gives 4 distinct options sharing no content word, over 200 seeded draws', () => {
    const rng = seeded(2024);
    for (let n = 0; n < 200; n++) {
      const target = real[Math.floor(rng() * real.length)];
      const options = buildOptions(target, real, rng);
      expect(options, target.en).toHaveLength(4);
      expect(new Set(options.map((o) => o.id)).size).toBe(4);
      expect(new Set(options.map((o) => wordKey(o.he))).size).toBe(4);
      const seen = new Set<string>();
      for (const o of options)
        for (const w of contentWords(o.en)) {
          expect(seen.has(w), `${target.en} -> "${w}" repeated in ${options.map((x) => x.en).join(' | ')}`).toBe(false);
          seen.add(w);
        }
    }
  });
});
