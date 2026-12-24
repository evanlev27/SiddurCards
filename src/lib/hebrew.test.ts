import { describe, expect, it } from 'vitest';
import { hasNiqqud, isHebrew, speechText, stripCantillation, stripNiqqud } from './hebrew';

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
  it('speechText replaces divine name', () => {
    expect(speechText('בָּרוּךְ אַתָּה יְהֹוָה')).toBe('בָּרוּךְ אַתָּה אֲדֹנָי');
    expect(speechText('לַיהוָה')).toBe('לאֲדֹנָי');
    expect(speechText('יְיָ')).toBe('אֲדֹנָי');
    expect(speechText('יְיָ:')).toBe('אֲדֹנָי:');
    expect(speechText('וַיהוָה אֱלֹהֵינוּ')).toBe('ואֲדֹנָי אֱלֹהֵינוּ');
  });
  it('speechText leaves other words', () => {
    expect(speechText('יִשְׂרָאֵל שָׁלוֹם')).toBe('יִשְׂרָאֵל שָׁלוֹם');
  });
});
