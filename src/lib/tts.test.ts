import { describe, expect, it } from 'vitest';
import { automaticVoice, resolveVoice, sortVoices, speechEnglish, voiceInfo, voiceLang, voicesForLang, type VoiceLike } from './tts';

const v = (name: string, lang: string, voiceURI = name, localService = true): VoiceLike => ({ name, lang, voiceURI, localService });

describe('voiceInfo', () => {
  it('tags quality from uri or name, case-insensitively', () => {
    expect(voiceInfo(v('Carmit', 'he-IL', 'com.apple.voice.compact.he-IL.Carmit')).tag).toBe('Compact');
    expect(voiceInfo(v('Carmit', 'he-IL', 'com.apple.voice.ENHANCED.he-IL.Carmit')).tag).toBe('Enhanced');
    expect(voiceInfo(v('Carmit (Premium)', 'he-IL')).tag).toBe('Premium');
    expect(voiceInfo(v('Siri Voice 2', 'he-IL')).tag).toBe('Siri');
    expect(voiceInfo(v('Google עברית', 'he-IL')).tag).toBe('Default');
  });
  it('labels online voices and optionally the language', () => {
    expect(voiceInfo(v('Carmit', 'he-IL', 'c', false)).label).toBe('Carmit · Default (online)');
    expect(voiceInfo(v('Carmit', 'he-IL'), true).label).toBe('Carmit · Default · he-IL');
  });
});

describe('sorting and selection', () => {
  const all = [
    v('Zed', 'he-IL', 'x.compact.zed'),
    v('Beta', 'he-IL'),
    v('Alpha', 'he-IL', 'a.premium.alpha'),
    v('Gamma', 'iw-IL', 'g.enhanced.gamma'),
    v('Siri Voice 2', 'he-IL'),
    v('Samantha', 'en-US'),
  ];
  it('orders Premium > Enhanced > Siri > Default > Compact, then name', () => {
    expect(sortVoices(all.slice(0, 5)).map((x) => x.name)).toEqual(['Alpha', 'Gamma', 'Siri Voice 2', 'Beta', 'Zed']);
  });
  it('filters by language including iw and picks the best automatically', () => {
    expect(voiceLang(v('G', 'iw-IL'))).toBe('he');
    expect(voiceLang(v('F', 'fr-FR'))).toBeNull();
    expect(voicesForLang(all, 'he')).toHaveLength(5);
    expect(automaticVoice(all, 'he')?.name).toBe('Alpha');
    expect(automaticVoice(all, 'en')?.name).toBe('Samantha');
    expect(automaticVoice([], 'he')).toBeUndefined();
  });
  it('resolveVoice prefers the configured uri even across languages, else automatic', () => {
    expect(resolveVoice(all, 'Samantha', 'he')?.name).toBe('Samantha');
    expect(resolveVoice(all, 'missing', 'he')?.name).toBe('Alpha');
    expect(resolveVoice(all, null, 'en')?.name).toBe('Samantha');
  });
});

describe('automatic English voice', () => {
  it('prefers Samantha over a higher-ranked voice', () => {
    const vs = [v('Alex', 'en-US', 'a.premium.alex'), v('Samantha', 'en-GB', 'com.apple.voice.compact.en-GB.Samantha'), v('Daniel', 'en-GB')];
    expect(automaticVoice(vs, 'en')?.name).toBe('Samantha');
    expect(automaticVoice(vs.slice(0, 1).concat(vs.slice(2)), 'en')?.name).toBe('Alex');
  });
});

describe('speechEnglish', () => {
  it('replaces Names of God and strips Hebrew and brackets', () => {
    expect(speechEnglish('Blessed are You, Adonoy our God')).toBe('Blessed are You, Hashem our God');
    expect(speechEnglish('adonai and ADONOY and Jehovah, Yahweh, YHWH')).toBe('Hashem and Hashem and Hashem, Hashem, Hashem');
    expect(speechEnglish('Elohim; Shaddai; Yah! Yahoo')).toBe('Elokim; Shakai; Kah! Yahoo');
    expect(speechEnglish('give [thanks] שָׁלוֹם now')).toBe('give thanks  now');
  });
});
