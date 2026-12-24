import { describe, expect, it } from 'vitest';
import { contextAround, isWordSurface, surfaceOf, tokenize, wordKey } from './words';

describe('wordKey', () => {
  it('merges dagesh-on-first-letter variants', () => {
    expect(wordKey('בָּרוּךְ')).toBe(wordKey('בָרוּךְ'));
    expect(wordKey('תּוֹרָה')).toBe(wordKey('תוֹרָה'));
  });
  it('keeps dagesh elsewhere and on other first letters', () => {
    expect(wordKey('הַבַּיִת')).not.toBe(wordKey('הַבַיִת'));
    expect(wordKey('וּבָא')).not.toBe(wordKey('וְבָא'));
  });
  it('ignores meteg and holam haser', () => {
    expect(wordKey('אֱלֹהֵֽינוּ')).toBe(wordKey('אֱלֹהֵינוּ'));
    expect(wordKey('מֶ\u05BDלֶךְ')).toBe(wordKey('מֶלֶךְ'));
    expect(wordKey('כֹּל')).toBe(wordKey('כֹּל'.replace('\u05B9', '\u05BA')));
  });
  it('distinguishes different vowels', () => {
    expect(wordKey('מֶלֶךְ')).not.toBe(wordKey('מַלְכָּה'));
    expect(wordKey('אַתָּה')).not.toBe(wordKey('אַתֶּה'));
  });
  it('is idempotent', () => {
    for (const w of ['בָּרוּךְ', 'שִׁמְךָ', 'וַיְהִי', 'גָּדוֹל', 'לַיהוָה'])
      expect(wordKey(wordKey(w))).toBe(wordKey(w));
  });
});

describe('tokenize', () => {
  it('splits on whitespace and maqaf, drops punctuation from surfaces', () => {
    const t = tokenize('עַל־כֵּן יְהֹוָה׃ (שָׁלוֹם)');
    expect(t.map((x) => x.word)).toEqual(['עַל', 'כֵּן', 'יְהֹוָה', 'שָׁלוֹם']);
    expect(t[0].text).toBe('עַל־');
  });
  it('joins non-breaking-hyphen splits', () => {
    expect(tokenize('יְ\u2011יָ').map((x) => x.word)).toEqual(['יְיָ']);
  });
  it('drops unvocalized and vowelless tokens', () => {
    const t = tokenize('ואחר שיקבענה אֱלֹהֵינוּ 12 -');
    expect(t.filter((x) => x.word).map((x) => x.word)).toEqual(['אֱלֹהֵינוּ']);
    expect(isWordSurface(surfaceOf('שׁ'))).toBe(false);
  });
  it('strips meteg from context text but keeps punctuation', () => {
    const t = tokenize('אֱלֹהֵֽינוּ מֶֽלֶךְ הָעוֹלָם:');
    expect(t[0].text).toBe('אֱלֹהֵינוּ');
    expect(t[2].text).toBe('הָעוֹלָם:');
  });
  it('builds context without crossing the segment', () => {
    const t = tokenize('א ב ג עַל־כֵּן ה ו ז ח ט');
    const i = t.findIndex((x) => x.word === 'כֵּן');
    const c = contextAround(t, i);
    expect(c.before).toBe('א ב ג עַל־');
    expect(c.after).toBe('ה ו ז ח');
    expect(contextAround(t, 0).before).toBe('');
  });
});
