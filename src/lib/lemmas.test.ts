import { describe, expect, it } from 'vitest';
import { buildLemmaCards, checkLemmaData, divineProblems, lemmaForms, lemmaId, parseLemmaMap, parseLemmas, type LemmaOcc } from './lemmas';
import { wordKey } from './words';

const MAP = `# comment
הוֹלֵךְ\tלָלֶכֶת
הָלְכוּ\tלָלֶכֶת
יֵלֵךְ\tלָלֶכֶת
יְהֹוָה\t-
אֵת\tאֵת#with
אֶת\tאֶת#obj
`;
const LEMMAS = `# lemma pos en root notes
לָלֶכֶת\tv\tto walk\tה-ל-ך\t
אֵת#with\tp\twith\t\t
אֶת#obj\tp\t(object marker)\t\tnot translated
`;

const key = (s: string) => wordKey(s);
const occ = (surface: string, extra: Partial<LemmaOcc> = {}): LemmaOcc => ({
  key: key(surface),
  surface,
  prayer: 'P',
  before: 'b',
  after: 'a',
  en: 'He walks.',
  ...extra,
});

describe('parsing', () => {
  const map = parseLemmaMap(MAP);
  const lemmas = parseLemmas(LEMMAS);
  it('maps forms by wordKey and keeps exclusions', () => {
    expect(map.get(key('הוֹלֵךְ'))).toBe('לָלֶכֶת');
    expect(map.get(key('יְהֹוָה'))).toBe('-');
    expect(map.size).toBe(6);
  });
  it('parses lemmas with tags, pos and optional columns', () => {
    expect([...lemmas.keys()]).toEqual(['לָלֶכֶת', 'אֵת#with', 'אֶת#obj']);
    expect(lemmas.get('אֵת#with')).toMatchObject({ he: 'אֵת', tag: 'with', pos: 'p', en: 'with' });
    expect(lemmas.get('לָלֶכֶת')).toMatchObject({ root: 'ה-ל-ך', notes: undefined });
  });
  it('warns on conflicting remaps and bad rows', () => {
    const w: string[] = [];
    parseLemmaMap('אב\tx\nאב\ty\nlonely\n', (m) => w.push(m));
    expect(w).toHaveLength(2);
  });
  it('builds lemma ids with homograph tags', () => {
    expect(lemmaId('אֵת#with')).toBe(`l:${key('אֵת')}#with`);
    expect(lemmaId('לָלֶכֶת')).toBe(`l:${key('לָלֶכֶת')}`);
    expect(lemmaId('אֵת#with')).not.toBe(lemmaId('אֵת#obj'));
  });
});

describe('buildLemmaCards', () => {
  const map = parseLemmaMap(MAP);
  const lemmas = parseLemmas(LEMMAS);
  const display = new Map([...map.keys()].map((k) => [k, k]));
  const ctx = { map, lemmas, display };

  it('merges forms into one card in first-occurrence order', () => {
    const cards = buildLemmaCards([occ('אֶת'), occ('הוֹלֵךְ'), occ('הָלְכוּ'), occ('הוֹלֵךְ'), occ('יֵלֵךְ', { prayer: 'Q' })], ctx);
    expect(cards.map((c) => c.id)).toEqual([lemmaId('אֶת#obj'), lemmaId('לָלֶכֶת')]);
    const walk = cards[1];
    expect(walk).toMatchObject({ raw: 'לָלֶכֶת', order: 1, prayer: 'P' });
    expect(walk.forms).toEqual([key('הוֹלֵךְ'), key('הָלְכוּ'), key('יֵלֵךְ')]);
    expect(walk.ctx).toMatchObject({ word: 'הוֹלֵךְ', before: 'b', after: 'a', en: 'He walks.' });
    expect('ref' in walk || 'aliases' in walk || 'type' in walk).toBe(false);
  });
  it('skips excluded and unmapped forms, and long English context', () => {
    const cards = buildLemmaCards([occ('יְהֹוָה'), occ('שָׁלוֹם'), occ('הוֹלֵךְ', { en: Array(41).fill('w').join(' ') })], ctx);
    expect(cards).toHaveLength(1);
    expect(cards[0].ctx.en).toBeUndefined();
  });
  it('caps forms per deck at 8', () => {
    const m = new Map<string, string>();
    const forms = Array.from({ length: 12 }, (_, i) => 'אב' + 'ג'.repeat(i + 1));
    forms.forEach((f) => m.set(key(f), 'לָלֶכֶת'));
    const cards = buildLemmaCards(forms.map((f) => occ(f)), { ...ctx, map: m, display: new Map() });
    expect(cards[0].forms).toHaveLength(8);
  });
});

describe('lemmaForms', () => {
  it('lists every corpus form per lemma, deduplicated, in first-occurrence order', () => {
    const map = parseLemmaMap(MAP);
    const display = new Map([...map.keys()].map((k) => [k, k]));
    const occs = ['הוֹלֵךְ', 'יְהֹוָה', 'הָלְכוּ', 'הוֹלֵךְ', 'יֵלֵךְ'].map((f) => ({ key: key(f) }));
    const forms = lemmaForms(occs, map, display);
    expect(forms.get('לָלֶכֶת')).toEqual([key('הוֹלֵךְ'), key('הָלְכוּ'), key('יֵלֵךְ')]);
    expect(forms.has('-')).toBe(false);
  });
});

describe('data checks', () => {
  it('reports unmapped forms, missing lemmas and bad rows', () => {
    const map = parseLemmaMap('הוֹלֵךְ\tלָלֶכֶת\nאֵת\tאֵת#with\nמֶלֶךְ\tמֶלֶךְ');
    const lemmas = parseLemmas('לָלֶכֶת\tv\t\t\t\nמֶלֶךְ\tzz\tking');
    const display = new Map([[key('שָׁלוֹם'), 'שָׁלוֹם']]);
    const r = checkLemmaData([key('שָׁלוֹם'), key('הוֹלֵךְ')], display, map, lemmas);
    expect(r.unmapped).toEqual(['שָׁלוֹם']);
    expect(r.missingLemmas).toEqual(['אֵת#with']);
    expect(r.badLemmas).toEqual(['לָלֶכֶת (empty en)', 'מֶלֶךְ (bad pos "zz")']);
  });
});

describe('divineProblems', () => {
  const item = (he: string, en = 'x', forms?: string[]) => ({ id: 'l:1', he, en, forms });
  it('passes ordinary cards, including וְהָיָה', () => {
    expect(divineProblems([item('הָיָה', 'to be', ['וְהָיָה', 'הוֹלֵךְ']), item('אֵל', 'God (El)')])).toEqual([]);
  });
  it('flags Names in he, forms and English', () => {
    expect(divineProblems([item('יְהֹוָה')])).toHaveLength(1);
    expect(divineProblems([item('טוֹב', 'good', ['לַיהוָה'])])).toHaveLength(1);
    expect(divineProblems([item('אֱלֹהִים')])).toHaveLength(1);
    expect(divineProblems([item('אֵלָיו', 'Adonoy is good')])).toHaveLength(1);
    expect(divineProblems([item('אֵלָיו', 'a yahoo')])).toEqual([]);
  });
});
