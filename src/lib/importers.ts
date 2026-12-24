import Papa from 'papaparse';
import { isHebrew } from './hebrew';

export interface PairCard {
  he: string;
  en: string;
}

export interface DelimitedResult {
  cards: PairCard[];
  heColumn: number;
  warnings: string[];
  rows: string[][];
}

const HEADER_RE = /^(hebrew|term|front|word|english|definition|back|meaning)$/i;
const DELIMITERS = ['\t', ',', ';'];

function parseWith(text: string, delimiter: string): string[][] {
  const { data } = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: 'greedy' });
  return data.map((r) => r.map((c) => (c ?? '').trim())).filter((r) => r.some(Boolean));
}

function pickRows(text: string): string[][] {
  let best: string[][] = [];
  let bestScore = -1;
  for (const d of DELIMITERS) {
    const rows = parseWith(text, d);
    const score = rows.filter((r) => r.length >= 2).length;
    if (score > bestScore) {
      best = rows;
      bestScore = score;
    }
  }
  return best;
}

function build(rows: string[][], heColumn: number): DelimitedResult {
  const cards: PairCard[] = [];
  const warnings: string[] = [];
  rows.forEach((r, i) => {
    const he = r[heColumn] ?? '';
    const en = r.find((c, j) => j !== heColumn && c) ?? '';
    if (!he || !en) warnings.push(`Row ${i + 1} is missing a ${he ? 'English' : 'Hebrew'} side and was skipped.`);
    else cards.push({ he, en });
  });
  return { cards, heColumn, warnings, rows };
}

export function parseDelimited(text: string): DelimitedResult {
  let rows = pickRows(text);
  if (rows.length && rows[0].length >= 2 && rows[0].slice(0, 2).every((c) => HEADER_RE.test(c))) rows = rows.slice(1);
  const width = Math.max(0, ...rows.map((r) => r.length));
  let heColumn = 0;
  let best = -1;
  for (let c = 0; c < width; c++) {
    const n = rows.filter((r) => isHebrew(r[c] ?? '')).length;
    if (n > best) {
      best = n;
      heColumn = c;
    }
  }
  return build(rows, heColumn);
}

export function swapColumns(result: DelimitedResult): DelimitedResult {
  const width = Math.max(0, ...result.rows.map((r) => r.length));
  const other = Array.from({ length: width }, (_, i) => i).find((i) => i !== result.heColumn) ?? 0;
  return build(result.rows, other);
}

export function parseJsonDeck(text: string): { name?: string; cards: PairCard[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON.');
  }
  const obj = data as { name?: unknown; cards?: unknown };
  const list = Array.isArray(data) ? data : obj?.cards;
  if (!Array.isArray(list)) throw new Error('Expected an array of cards or an object with a "cards" array.');
  const cards = list.map((c: unknown, i) => {
    const { he, en } = (c ?? {}) as Record<string, unknown>;
    if (typeof he !== 'string' || typeof en !== 'string' || !he.trim() || !en.trim())
      throw new Error(`Card ${i + 1} needs non-empty "he" and "en" strings.`);
    return { he: he.trim(), en: en.trim() };
  });
  if (!cards.length) throw new Error('The deck has no cards.');
  return { name: !Array.isArray(data) && typeof obj.name === 'string' ? obj.name : undefined, cards };
}
