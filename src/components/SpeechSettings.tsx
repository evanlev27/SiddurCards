import { useEffect, useMemo, useRef, useState } from 'react';
import { updateSettings, useSettings } from '../db/repo';
import { allClipFiles } from '../data/audio';
import { useAudioIndex, useVoices } from '../hooks';
import { cachedClipCount, clipUrl, downloadClips } from '../lib/clips';
import { automaticVoice, speak, speakOpts, ttsSupported, voiceInfo, voiceLang, voicesForLang, sortVoices, type Lang } from '../lib/tts';
import { Panel, Segmented, Toggle } from './Controls';

const PREVIEW: Record<Lang, string> = {
  he: 'מוֹדֶה אֲנִי לְפָנֶיךָ מֶלֶךְ חַי וְקַיָּם',
  en: 'I give thanks before You, living and eternal King.',
};

const btn = 'min-h-11 rounded-lg border border-navy/30 px-4 font-medium text-navy active:bg-navy/5 disabled:opacity-40';

function VoiceField({ lang, label, all, voices }: { lang: Lang; label: string; all: boolean; voices: SpeechSynthesisVoice[] }) {
  const s = useSettings();
  const value = lang === 'he' ? s.tts.heVoiceURI : s.tts.enVoiceURI;
  const set = (v: string | null) => void updateSettings({ tts: lang === 'he' ? { heVoiceURI: v } : { enVoiceURI: v } });
  const options = voicesForLang(voices, lang);
  const groups = new Map<string, SpeechSynthesisVoice[]>();
  if (all) for (const v of sortVoices(voices)) groups.set(v.lang, [...(groups.get(v.lang) ?? []), v]);
  const listed = all ? voices : options;
  const auto = automaticVoice(voices, lang);
  const autoLabel = lang === 'en' && auto && /samantha/i.test(auto.name) ? 'Automatic (Samantha)' : 'Automatic (best available)';
  const orphan = value && !listed.some((v) => v.voiceURI === value);
  return (
    <div className="space-y-1 py-2">
      <label className="text-sm font-medium" htmlFor={`voice-${lang}`}>{label}</label>
      <div className="flex gap-2">
        <select
          id={`voice-${lang}`}
          data-testid={`voice-select-${lang}`}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-navy/30 bg-white px-2 text-base"
          value={value ?? ''}
          onChange={(e) => set(e.target.value || null)}
        >
          <option value="">{autoLabel}</option>
          {all
            ? [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([g, vs]) => (
                <optgroup key={g} label={g}>
                  {vs.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{voiceInfo(v).label}</option>)}
                </optgroup>
              ))
            : options.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{voiceInfo(v, false).label}</option>)}
          {orphan && <option value={value}>Selected voice (not in this list)</option>}
        </select>
        <button
          type="button"
          className={btn}
          disabled={!ttsSupported()}
          onClick={() => speak(PREVIEW[lang], lang, { voiceURI: value, rate: s.tts.rate, pitch: s.tts.pitch, source: 'device' })}
        >
          Preview
        </button>
      </div>
    </div>
  );
}

function Slider({ label, field, testId }: { label: string; field: 'rate' | 'pitch'; testId: string }) {
  const s = useSettings();
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm font-medium">{label} {s.tts[field].toFixed(2)}</span>
      <input
        type="range"
        data-testid={testId}
        aria-label={label}
        min={0.5}
        max={1.5}
        step={0.05}
        value={s.tts[field]}
        onChange={(e) => void updateSettings({ tts: { [field]: Number(e.target.value) } })}
        className="w-40 max-w-full"
      />
    </div>
  );
}

function RecordedAudio() {
  const s = useSettings();
  const idx = useAudioIndex();
  const [state, setState] = useState<{ cached: number; total: number; bytes: number; running: boolean; error: string }>({
    cached: 0,
    total: 0,
    bytes: 0,
    running: false,
    error: '',
  });
  const abort = useRef<AbortController | null>(null);
  const urls = useMemo(() => {
    if (!idx) return [];
    const f = allClipFiles(idx);
    return [...f.he.map((x) => clipUrl('he', x)), ...f.en.map((x) => clipUrl('en', x))];
  }, [idx]);

  useEffect(() => {
    if (!urls.length) return;
    void cachedClipCount(urls).then((cached) => setState((p) => ({ ...p, cached, total: urls.length })));
  }, [urls]);
  useEffect(() => () => abort.current?.abort(), []);

  const download = async () => {
    abort.current = new AbortController();
    setState((p) => ({ ...p, running: true, error: '', bytes: 0 }));
    try {
      await downloadClips(urls, (p) => setState((x) => ({ ...x, cached: p.done, total: p.total, bytes: p.bytes })), abort.current.signal);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setState((p) => ({ ...p, error: (e as Error).message }));
    }
    setState((p) => ({ ...p, running: false }));
  };
  const preview = (lang: Lang) => speak(PREVIEW[lang], lang, speakOpts(s.tts, lang, idx?.[`preview-${lang}`]?.[lang]));

  return (
    <div className="space-y-2 py-2">
      <p className="text-xs text-gray-600">Hebrew: Hila · English: Aria (Microsoft neural voices). Recorded clips play even when the ringer is off.</p>
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => preview('he')}>Preview Hebrew</button>
        <button type="button" className={btn} onClick={() => preview('en')}>Preview English</button>
      </div>
      <div className="space-y-2 rounded-lg bg-parchment p-3">
        <div data-testid="clip-status" className="text-sm">
          Offline audio: {state.cached} / {state.total || '…'} clips cached
          {state.running && ` · ${(state.bytes / 1e6).toFixed(1)} MB downloaded`}
        </div>
        {state.total > 0 && (
          <div className="h-2 overflow-hidden rounded-full bg-gray-200">
            <div className="h-full bg-navy" style={{ width: `${(state.cached / state.total) * 100}%` }} />
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" className={btn} disabled={state.running || !urls.length || state.cached >= state.total} onClick={() => void download()}>
            Download audio for offline
          </button>
          {state.running && (
            <button type="button" className={btn} onClick={() => abort.current?.abort()}>
              Pause
            </button>
          )}
        </div>
        {state.error && <p role="alert" className="text-xs text-red-700">{state.error}</p>}
      </div>
    </div>
  );
}

export function SpeechSettings() {
  const s = useSettings();
  const { voices, refresh } = useVoices();
  const [all, setAll] = useState(false);
  const [details, setDetails] = useState(false);
  const hebrew = sortVoices(voices.filter((v) => voiceLang(v) === 'he'));
  const recorded = s.tts.source === 'recorded';

  return (
    <Panel>
      <h2 className="mb-1 font-semibold text-navy">Speech</h2>
      <div className="divide-y divide-navy/10">
        <div className="space-y-1 py-2">
          <div className="text-sm font-medium">Voice source</div>
          <Segmented<'recorded' | 'device'>
            value={s.tts.source}
            onChange={(v) => void updateSettings({ tts: { source: v } })}
            options={[
              { value: 'recorded', label: 'Recorded', testId: 'source-recorded', ariaLabel: 'Recorded (works with ringer off)' },
              { value: 'device', label: 'iPhone voices', testId: 'source-device', ariaLabel: 'iPhone voices (ringer must be on)' },
            ]}
          />
          <p className="text-xs text-gray-600">{recorded ? 'Recorded (works with ringer off)' : 'iPhone voices (ringer must be on)'}</p>
        </div>
        {recorded ? (
          <>
            <Slider label="Speed" field="rate" testId="rate-slider" />
            <RecordedAudio />
          </>
        ) : (
          <>
            <VoiceField lang="he" label="Hebrew voice" all={all} voices={voices} />
            <VoiceField lang="en" label="English voice" all={all} voices={voices} />
            <label className="flex min-h-11 items-center gap-2 py-2 text-sm">
              <input type="checkbox" data-testid="all-voices" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-5 w-5" />
              Show voices for all languages
            </label>
            <Slider label="Speed" field="rate" testId="rate-slider" />
            <Slider label="Pitch" field="pitch" testId="pitch-slider" />
          </>
        )}
        <div className="flex items-center justify-between gap-3 py-2">
          <span className="text-sm font-medium">Auto-play</span>
          <Toggle label="Auto-play" checked={s.tts.autoPlay} onChange={(v) => void updateSettings({ tts: { autoPlay: v } })} />
        </div>
        {!recorded && (
          <div className="space-y-2 py-2">
            <p data-testid="voice-status" className="text-sm text-gray-700">
              {ttsSupported() ? `Safari reports ${voices.length} voices (${hebrew.length} Hebrew)` : 'Speech is not supported in this browser'}
            </p>
            <button type="button" className={btn} onClick={refresh}>Refresh voices</button>
            <div>
              <button type="button" aria-expanded={details} onClick={() => setDetails(!details)} className="text-sm font-medium text-navy underline">
                Voice details {details ? '▾' : '▸'}
              </button>
              {details && (
                <ul className="mt-2 space-y-2 text-xs text-gray-700">
                  {hebrew.length === 0 && <li>No Hebrew voices reported.</li>}
                  {hebrew.map((v) => (
                    <li key={v.voiceURI} className="rounded-lg bg-parchment p-2 [overflow-wrap:anywhere]">
                      <b>{v.name}</b> · {v.lang} · {v.localService ? 'local' : 'online'}
                      <br />
                      {v.voiceURI}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-xs text-gray-600">
              Downloaded Enhanced/Premium voices show up here. Apple doesn't let websites use every system voice — Siri voices are usually
              not offered to Safari or web apps. After downloading a voice in iPhone Settings → Accessibility → Spoken Content → Voices →
              Hebrew, fully close SiddurCards (swipe it away) and reopen it, then tap Refresh voices. iPhone voices are silenced by the
              ringer switch; use Recorded if you want sound with the ringer off.
            </p>
          </div>
        )}
      </div>
    </Panel>
  );
}
