import { createHash } from 'node:crypto';
import { isForbiddenWord, speechText } from '../src/lib/hebrew';
import { speechEnglish } from '../src/lib/tts';

export const HE_VOICE = 'he-IL-HilaNeural';
export const EN_VOICE = 'en-US-AriaNeural';

export const PREVIEW_HE = 'מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם';
export const PREVIEW_EN = 'I give thanks before You, living and eternal King.';

export const FORBIDDEN_EN = /\b(adonai|adonoy|elohim|shaddai|yah|jehovah|yahweh|yhwh)\b/i;

export interface Clip {
  file: string;
  /** raw edge-tts output name */
  raw: string;
  voice: string;
  lang: 'he' | 'en';
  text: string;
}

export type AudioIndex = Record<string, { he?: string; en?: string }>;

/** Encoding tag mixed into clip names so a different bitrate gets different files. */
export const ENCODING = '24k';

const hash16 = (input: string) => createHash('sha1').update(input).digest('hex').slice(0, 16) + '.mp3';

/** Name of the raw (untranscoded) edge-tts output, cached in scripts/.cache/raw. */
export const rawFileName = (voice: string, text: string): string => hash16(`${voice}\n${text}`);

export const clipFileName = (voice: string, text: string): string => hash16(`${voice}\n${text}\n${ENCODING}`);

export function buildClipList(decks: { cards: { id: string; he: string; en: string }[] }[]): { clips: Clip[]; index: AudioIndex; problems: string[] } {
  const clips = new Map<string, Clip>();
  const index: AudioIndex = {};
  const problems: string[] = [];
  const add = (lang: 'he' | 'en', text: string, where: string): string => {
    const voice = lang === 'he' ? HE_VOICE : EN_VOICE;
    const bad =
      lang === 'he' ? text.split(/[\s\u05BE]+/).some((t) => isForbiddenWord(t)) : FORBIDDEN_EN.test(text);
    if (bad) problems.push(`${where}: forbidden text "${text}"`);
    if (!text.trim()) problems.push(`${where}: empty ${lang} text`);
    const file = clipFileName(voice, text);
    clips.set(file, { file, raw: rawFileName(voice, text), voice, lang, text });
    return file;
  };
  for (const d of decks)
    for (const c of d.cards) {
      if (index[c.id]) continue;
      index[c.id] = { he: add('he', speechText(c.he), c.id), en: add('en', speechEnglish(c.en), c.id) };
    }
  index['preview-he'] = { he: add('he', speechText(PREVIEW_HE), 'preview-he') };
  index['preview-en'] = { en: add('en', speechEnglish(PREVIEW_EN), 'preview-en') };
  return { clips: [...clips.values()], index, problems };
}
