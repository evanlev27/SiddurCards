import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import pkg from '../../package.json';
import { Panel, Row, Segmented, Toggle } from '../components/Controls';
import { SpeechSettings } from '../components/SpeechSettings';
import { HebrewText } from '../components/HebrewText';
import {
  deleteCustomDeck,
  exportBackup,
  importBackup,
  resetProgress,
  saveCustomDeck,
  updateSettings,
  useSettings,
} from '../db/repo';
import { useCatalog } from '../hooks';
import { dayKey } from '../lib/dates';
import type { DelimitedResult, PairCard } from '../lib/importers';
import type { QueueOrder } from '../lib/queue';

const section = (title: string, children: ReactNode) => (
  <Panel>
    <h2 className="mb-1 font-semibold text-navy">{title}</h2>
    {children}
  </Panel>
);

const inputCls = 'min-h-11 rounded-lg border border-navy/30 bg-white px-3 text-base';
const btn = 'min-h-11 rounded-lg border border-navy/30 px-4 font-medium text-navy active:bg-navy/5 disabled:opacity-40';

type Parsed = { cards: PairCard[]; csv?: DelimitedResult; warnings: string[] } | { error: string } | null;

type Importers = typeof import('../lib/importers');

function parseInput(importers: Importers | null, text: string, fileName: string): Parsed {
  if (!text.trim() || !importers) return null;
  const { parseDelimited, parseJsonDeck } = importers;
  const looksJson = /\.json$/i.test(fileName) || /^\s*[[{]/.test(text);
  try {
    if (looksJson) return { cards: parseJsonDeck(text).cards, warnings: [] };
    const csv = parseDelimited(text);
    return { cards: csv.cards, csv, warnings: csv.warnings };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

function ImportDeck() {
  const settings = useSettings();
  const cat = useCatalog();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [swapped, setSwapped] = useState<DelimitedResult | null>(null);
  const [msg, setMsg] = useState('');
  const [importers, setImporters] = useState<Importers | null>(null);
  useEffect(() => {
    if (text.trim() && !importers) void import('../lib/importers').then(setImporters);
  }, [text, importers]);
  const base = useMemo(() => parseInput(importers, text, fileName), [importers, text, fileName]);
  const parsed = swapped && base && 'csv' in base ? { ...base, cards: swapped.cards, csv: swapped, warnings: swapped.warnings } : base;
  const custom = cat?.services.find((s) => s.id === 'custom')?.decks ?? [];

  const onFile = async (f?: File) => {
    if (!f) return;
    setFileName(f.name);
    setName((n) => n || f.name.replace(/\.[^.]+$/, ''));
    setSwapped(null);
    setText(await f.text());
  };
  const save = async () => {
    if (!parsed || 'error' in parsed) return;
    const title = name.trim() || 'Imported deck';
    await saveCustomDeck(title, parsed.cards);
    setMsg(`Saved "${title}" with ${parsed.cards.length} cards.`);
    setText('');
    setName('');
    setFileName('');
    setSwapped(null);
  };

  return section(
    'Import deck',
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Quizlet export (term⇥definition), CSV, or JSON.</p>
      <input type="file" accept=".csv,.tsv,.txt,.json" aria-label="Deck file" onChange={(e) => void onFile(e.target.files?.[0])} className="w-full text-sm" />
      <textarea
        aria-label="Paste cards"
        placeholder="…or paste cards here"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setSwapped(null);
        }}
        rows={4}
        className={`${inputCls} w-full py-2`}
      />
      <input aria-label="Deck name" placeholder="Deck name" value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} w-full`} />
      {parsed && 'error' in parsed && <p role="alert" className="text-sm text-red-700">{parsed.error}</p>}
      {parsed && !('error' in parsed) && (
        <div className="space-y-2" data-testid="import-preview">
          <div className="text-sm text-gray-700">
            {parsed.cards.length} cards{parsed.csv ? ` · Hebrew column ${parsed.csv.heColumn + 1}` : ''}
          </div>
          <ul className="divide-y divide-navy/10 rounded-lg border border-navy/10">
            {parsed.cards.slice(0, 5).map((c, i) => (
              <li key={i} className="flex items-center justify-between gap-2 px-3 py-1">
                <HebrewText text={c.he} showNiqqud={settings.showNiqqud} className="text-lg" />
                <span className="min-w-0 text-sm text-gray-600 [overflow-wrap:anywhere]">{c.en}</span>
              </li>
            ))}
          </ul>
          {parsed.warnings.map((w) => (
            <p key={w} className="text-xs text-amber-700">{w}</p>
          ))}
          <div className="flex flex-wrap gap-2">
            {parsed.csv && (
              <button type="button" className={btn} onClick={() => setSwapped(importers!.swapColumns(parsed.csv!))}>
                Swap columns
              </button>
            )}
            <button type="button" className={`${btn} bg-navy !text-white`} disabled={!parsed.cards.length} onClick={() => void save()}>
              Save deck
            </button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="text-sm text-emerald-700">{msg}</p>}
      {custom.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">My Decks</h3>
          <ul>
            {custom.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 py-1">
                <span className="min-w-0 truncate text-sm">{d.title} ({d.cardCount})</span>
                <button
                  type="button"
                  className={`${btn} !min-h-10 text-red-700`}
                  onClick={() => confirm(`Delete "${d.title}" and its progress?`) && void deleteCustomDeck(d.id)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>,
  );
}

function Backup() {
  const { lastBackupAt } = useSettings();
  const [msg, setMsg] = useState('');
  const doExport = async () => {
    const blob = new Blob([JSON.stringify(await exportBackup(), null, 2)], { type: 'application/json' });
    const file = new File([blob], `siddurcards-backup-${dayKey()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        await updateSettings({ lastBackupAt: Date.now() });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(a.href);
    await updateSettings({ lastBackupAt: Date.now() });
  };
  const doImport = async (f?: File) => {
    if (!f) return;
    try {
      const obj: unknown = JSON.parse(await f.text());
      if (!confirm('Replace ALL current data with this backup?')) return;
      await importBackup(obj);
      setMsg('Backup restored.');
    } catch (e) {
      setMsg(e instanceof SyntaxError ? 'That file is not valid JSON.' : (e as Error).message);
    }
  };
  return (
    <div id="backup">
      {section(
    'Backup',
    <div className="space-y-3">
      <p data-testid="last-backup" className="text-sm text-gray-700">
        Last backup: {lastBackupAt ? new Date(lastBackupAt).toLocaleDateString() : 'never'}
      </p>
      <button type="button" className={btn} onClick={() => void doExport()}>
        Export backup
      </button>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Import backup</span>
        <input type="file" accept=".json,application/json" onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = ''; }} className="w-full" />
      </label>
      {msg && <p role="status" className="text-sm text-navy">{msg}</p>}
    </div>,
      )}
    </div>
  );
}

export default function SettingsPage() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#backup') document.getElementById('backup')?.scrollIntoView({ block: 'start' });
  }, [hash]);
  const s = useSettings();
  const num = (key: 'dailyGoal' | 'newPerDay', min: number, max: number) => (
    <input
      type="number"
      inputMode="numeric"
      aria-label={key}
      min={min}
      max={max}
      value={s[key]}
      onChange={(e) => {
        const v = Math.round(Number(e.target.value));
        if (v >= min && v <= max) void updateSettings({ [key]: v });
      }}
      className={`${inputCls} w-24 text-right`}
    />
  );
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Settings</h1>
      {section(
        'Study',
        <div className="divide-y divide-navy/10">
          <Row label="Daily goal" hint="Set to 1 to count any review session">{num('dailyGoal', 1, 500)}</Row>
          <Row label="New cards per day">{num('newPerDay', 0, 500)}</Row>
          <Row label="Default order">
            <Segmented<QueueOrder>
              value={s.defaultOrder}
              onChange={(v) => void updateSettings({ defaultOrder: v })}
              options={[{ value: 'siddur', label: 'Siddur' }, { value: 'shuffle', label: 'Shuffle' }]}
            />
          </Row>
          <Row label="New words" hint="Most common first teaches the words you'll meet most often in davening.">
            <Segmented<'frequency' | 'siddur'>
              value={s.newOrder}
              onChange={(v) => void updateSettings({ newOrder: v })}
              options={[
                { value: 'frequency', label: 'Most common', testId: 'neworder-frequency' },
                { value: 'siddur', label: 'Siddur order', testId: 'neworder-siddur' },
              ]}
            />
          </Row>
          <Row label="Show niqqud"><Toggle label="Show niqqud" checked={s.showNiqqud} onChange={(v) => void updateSettings({ showNiqqud: v })} /></Row>
          <Row label="Default direction">
            <Segmented<'he-en' | 'en-he'>
              value={s.direction}
              onChange={(v) => void updateSettings({ direction: v })}
              options={[{ value: 'he-en', label: 'HE→EN' }, { value: 'en-he', label: 'EN→HE' }]}
            />
          </Row>
          <div className="pt-3 text-sm font-semibold text-navy">Rest days</div>
          <Row label="Shabbat" hint="Saturdays never break my streak">
            <Toggle label="Shabbat rest day" checked={s.shabbatRest} onChange={(v) => void updateSettings({ shabbatRest: v })} />
          </Row>
          <Row label="Yom Tov" hint="Holidays never break my streak">
            <Toggle label="Yom Tov rest days" checked={s.yomTovRest} onChange={(v) => void updateSettings({ yomTovRest: v })} />
          </Row>
          <Row label="I keep one-day Yom Tov (Israel)">
            <Toggle label="Israel one-day Yom Tov" checked={s.israel} onChange={(v) => void updateSettings({ israel: v })} />
          </Row>
          <Row label="Anonymous usage analytics" hint="Share aggregate opens, sessions and reviews. No card answers or personal details are collected.">
            <Toggle label="Anonymous usage analytics" checked={s.analyticsEnabled} onChange={(v) => void updateSettings({ analyticsEnabled: v })} />
          </Row>
        </div>,
      )}
      <SpeechSettings />
      <ImportDeck />
      <Backup />
      {section(
        'Reset',
        <button
          type="button"
          className={`${btn} text-red-700`}
          onClick={() => confirm('Erase all progress, streaks and review history?') && void resetProgress()}
        >
          Reset progress
        </button>,
      )}
      {section(
        'About',
        <p className="text-sm text-gray-700">
          Texts: The Metsudah Siddur (1981) and the Metsudah linear translation by Avrohom Davis, via Sefaria.org, CC-BY. Some Berachot texts:
          Sefaria community versions. SiddurCards v{pkg.version}
        </p>,
      )}
      <p data-testid="build-id" className="pb-2 text-center text-xs text-gray-400">
        Version {__BUILD_ID__} · {__BUILD_DATE__}
      </p>
    </div>
  );
}
