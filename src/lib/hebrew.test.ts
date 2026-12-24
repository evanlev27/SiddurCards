import { describe, expect, it } from 'vitest';
import { hasNiqqud, isForbiddenWord, isHebrew, speechText, stripCantillation, stripNiqqud } from './hebrew';

describe('hebrew', () => {
  it('stripNiqqud keeps maqaf and letters', () => {
    expect(stripNiqqud('בָּרוּךְ אַתָּה')).toBe('ברוך אתה');
    expect(stripNiqqud('עַל־כֵּן')).toBe('על־כן');
  });
  it('hasNiqqud', () => {
    expect(hasNiqqud('שָׁלוֹם')).toBe(true);
    expect(hasNiqqud('שלום')).toBe(false);
    expect(hasNiqqud('hello')).toBe(false);
  });
  it('isHebrew', () => {
    expect(isHebrew('א')).toBe(true);
    expect(isHebrew('abc')).toBe(false);
  });
  it('stripCantillation keeps niqqud, maqaf', () => {
    expect(stripCantillation('בְּרֵאשִׁ\u0596ית')).toBe('בְּרֵאשִׁית');
    expect(stripCantillation('א\u05C0ב\u05BE')).toBe('אב\u05BE');
  });
  it('speechText never outputs the Name or Elohim', () => {
    const out = speechText('בָּרוּךְ אַתָּה יְהֹוָה אֱלֹהֵינוּ');
    expect(stripNiqqud(out)).not.toMatch(/יהוה|אלה/);
    expect(out).toContain('הַשֵּׁם');
    expect(out).toContain('אֱלֹקֵינוּ');
    expect(out.startsWith('בָּרוּךְ אַתָּה')).toBe(true);
  });
  it('speechText handles prefixes, punctuation and the double-yod abbreviation', () => {
    expect(speechText('לַיהוָֹה')).toMatch(/^לַ?הַשֵּׁם$/);
    expect(speechText('וַיהוָה')).toMatch(/^וַ?הַשֵּׁם$/);
    expect(speechText('יְיָ:')).toBe('הַשֵּׁם:');
    expect(speechText('יְ\u2011יָ')).toBe('הַשֵּׁם');
    expect(speechText('אֲדֹנָי')).toBe('הַשֵּׁם');
  });
  it('speechText handles Elohim variants', () => {
    expect(speechText('אֱלֹהִים')).toBe('אֱלֹקִים');
    expect(speechText('לֵאלֹהֵי')).toBe('לֵאלֹקֵי');
    expect(speechText('אֱ\u2011לֹהֵינוּ')).toBe('אֱלֹקֵינוּ');
    expect(speechText('אֱלוֹהַּ')).toBe('אֱלוֹקַּ');
  });
  it('speechText handles Yah, Hallelu-Yah, Shaddai and El', () => {
    expect(speechText('הַלְלוּיָהּ')).toBe('הַלְלוּקָהּ');
    expect(speechText('יָהּ')).toBe('קָהּ');
    expect(speechText('שַׁדַּי')).toBe('שַׁקַּי');
    expect(speechText('אֵל')).toBe('קֵל');
    expect(speechText('לָאֵל')).toBe('לָקֵל');
  });
  it('speechText leaves ordinary words alone', () => {
    for (const w of ['אֵלֶּה', 'אֶל', 'שָׂדָי', 'וְהָיָה', 'הָיָה', 'שָׁלוֹם', 'אָדוֹן', 'עַל־כֵּן'])
      expect(speechText(w), w).toBe(w);
  });
  it('isForbiddenWord flags Names but not ordinary words', () => {
    for (const w of ['יְהֹוָה', 'לַיהוָה', 'אֲדֹנָי', 'אֱלֹהִים', 'יָהּ', 'שַׁדַּי', 'וֵאלֹהֵי']) expect(isForbiddenWord(w), w).toBe(true);
    for (const w of ['וְהָיָה', 'אֵל', 'הַלְלוּיָהּ', 'אֵלֶּה', 'שָׁלוֹם', 'בִּכְיִי']) expect(isForbiddenWord(w), w).toBe(false);
  });
  it('speechText leaves other words', () => {
    expect(speechText('יִשְׂרָאֵל שָׁלוֹם')).toBe('יִשְׂרָאֵל שָׁלוֹם');
  });
});
