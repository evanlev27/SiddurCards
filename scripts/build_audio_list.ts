import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DeckFile } from '../src/data/types';
import { buildClipList } from './audio_lib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DECKS = join(ROOT, 'src', 'data', 'decks');

const decks = readdirSync(DECKS)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(DECKS, f), 'utf8')) as DeckFile);

const { clips, index, problems } = buildClipList(decks);
if (problems.length) {
  console.error(`${problems.length} problem(s):`);
  problems.slice(0, 30).forEach((p) => console.error('  - ' + p));
  process.exit(1);
}

mkdirSync(join(ROOT, 'scripts', 'audio'), { recursive: true });
writeFileSync(join(ROOT, 'scripts', 'audio', 'clips.json'), JSON.stringify(clips, null, 1) + '\n', 'utf8');
writeFileSync(join(ROOT, 'src', 'data', 'audio.json'), JSON.stringify(index) + '\n', 'utf8');
const n = (lang: string) => clips.filter((c) => c.lang === lang).length;
console.log(`${Object.keys(index).length} index entries; ${clips.length} clips (he ${n('he')}, en ${n('en')})`);
