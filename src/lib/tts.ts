import { speechText } from './hebrew';

export type Lang = 'he' | 'en';

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function getVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!ttsSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener('voiceschanged', done);
      clearTimeout(timer);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(done, timeoutMs);
    synth.addEventListener('voiceschanged', done);
  });
}

const langMatch = (v: SpeechSynthesisVoice, lang: Lang) => {
  const l = v.lang.toLowerCase().replace('_', '-');
  return lang === 'he' ? l.startsWith('he') || l.startsWith('iw') : l.startsWith('en');
};

export async function voicesFor(lang: Lang): Promise<SpeechSynthesisVoice[]> {
  return (await getVoices()).filter((v) => langMatch(v, lang));
}

export async function hasVoice(lang: Lang): Promise<boolean> {
  return (await voicesFor(lang)).length > 0;
}

export function speak(text: string, lang: Lang, opts: { voiceURI?: string | null; rate?: number } = {}): void {
  if (!ttsSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(lang === 'he' ? speechText(text) : text.replace(/[[\]]/g, ''));
  utter.lang = lang === 'he' ? 'he-IL' : 'en-US';
  utter.rate = opts.rate ?? 0.9;
  const voices = synth.getVoices().filter((v) => langMatch(v, lang));
  const voice = voices.find((v) => v.voiceURI === opts.voiceURI) ?? voices[0];
  if (voice) utter.voice = voice;
  synth.speak(utter);
}
