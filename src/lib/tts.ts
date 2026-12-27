import type { Settings } from '../db/db';
import { clipUrl, playClip } from './clips';
import { speechText } from './hebrew';

export type Lang = 'he' | 'en';
export type VoiceLike = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI' | 'localService'>;

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

const norm = (lang: string) => lang.toLowerCase().replace('_', '-');

export const voiceLang = (v: VoiceLike): Lang | null => {
  const l = norm(v.lang);
  return l.startsWith('he') || l.startsWith('iw') ? 'he' : l.startsWith('en') ? 'en' : null;
};

const TAGS = [
  { re: /premium/i, tag: 'Premium' },
  { re: /enhanced/i, tag: 'Enhanced' },
  { re: /siri/i, tag: 'Siri' },
  { re: /compact/i, tag: 'Compact' },
] as const;
const RANK: Record<string, number> = { Premium: 0, Enhanced: 1, Siri: 2, Default: 3, Compact: 4 };

export function voiceInfo(v: VoiceLike, withLang = false): { tag: string; rank: number; online: boolean; label: string } {
  const hay = `${v.voiceURI} ${v.name}`;
  const tag = TAGS.find((t) => t.re.test(hay))?.tag ?? 'Default';
  const online = v.localService === false;
  const label = `${v.name} · ${tag}${online ? ' (online)' : ''}${withLang ? ` · ${v.lang}` : ''}`;
  return { tag, rank: RANK[tag], online, label };
}

export function sortVoices<T extends VoiceLike>(voices: T[]): T[] {
  return [...voices].sort((a, b) => voiceInfo(a).rank - voiceInfo(b).rank || a.name.localeCompare(b.name));
}

export const voicesForLang = <T extends VoiceLike>(voices: T[], lang: Lang): T[] =>
  sortVoices(voices.filter((v) => voiceLang(v) === lang));

export const automaticVoice = <T extends VoiceLike>(voices: T[], lang: Lang): T | undefined => {
  const ranked = voicesForLang(voices, lang);
  return (lang === 'en' ? ranked.find((v) => /samantha/i.test(v.name)) : undefined) ?? ranked[0];
};

/** English text for TTS: Names of God are spoken the way they are said outside prayer. */
export function speechEnglish(text: string): string {
  return text
    .replace(/[\u0590-\u05FF]/g, '')
    .replace(/[[\]]/g, '')
    .replace(/\bAdon(oy|ai)\b/gi, 'Hashem')
    .replace(/\b(Jehovah|Yahweh|YHWH)\b/gi, 'Hashem')
    .replace(/\bElohim\b/gi, 'Elokim')
    .replace(/\bShaddai\b/gi, 'Shakai')
    .replace(/\bYah\b/g, 'Kah');
}

/** Configured voice (any language) if present, otherwise the best voice for `lang`. */
export function resolveVoice<T extends VoiceLike>(voices: T[], voiceURI: string | null | undefined, lang: Lang): T | undefined {
  return (voiceURI ? voices.find((v) => v.voiceURI === voiceURI) : undefined) ?? automaticVoice(voices, lang);
}

export interface SpeakOpts {
  voiceURI?: string | null;
  rate?: number;
  pitch?: number;
  /** recorded clip file name for this text (see src/data/audio.json) */
  clip?: string;
  source?: 'recorded' | 'device';
}

function speakOnDevice(text: string, lang: Lang, opts: SpeakOpts): void {
  if (!ttsSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(lang === 'he' ? speechText(text) : speechEnglish(text));
  const voice = resolveVoice(synth.getVoices(), opts.voiceURI, lang);
  utter.lang = voice?.lang ?? (lang === 'he' ? 'he-IL' : 'en-US');
  if (voice) utter.voice = voice;
  utter.rate = opts.rate ?? 0.9;
  utter.pitch = opts.pitch ?? 1;
  synth.speak(utter);
}

/** Plays the recorded clip when one is available (and wanted), otherwise speaks with the device voice. */
export function speak(text: string, lang: Lang, opts: SpeakOpts = {}): void {
  if (opts.source !== 'device' && opts.clip) {
    void playClip(clipUrl(lang, opts.clip), opts.rate ?? 1).then((ok) => {
      if (!ok) speakOnDevice(text, lang, opts);
    });
    return;
  }
  speakOnDevice(text, lang, opts);
}

/** speak() options for a card side, from the saved speech settings. */
export const speakOpts = (tts: Settings['tts'], lang: Lang, clip?: string): SpeakOpts => ({
  voiceURI: lang === 'he' ? tts.heVoiceURI : tts.enVoiceURI,
  rate: tts.rate,
  pitch: tts.pitch,
  clip,
  source: tts.source,
});
