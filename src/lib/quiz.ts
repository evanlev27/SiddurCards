import { wordKey } from './words';

export interface QuizLemma {
  id: string;
  he: string;
  en: string;
  pos?: string;
  root?: string;
  freq: number;
}

/** Text before the first ';' (lower-cased): the main meaning, used to avoid look-alike answers. */
export const firstGloss = (en: string): string => en.split(';')[0].trim().toLowerCase();

const RANK_WINDOW = 200;

const STOPWORDS = new Set(['to', 'the', 'a', 'an', 'of', 'and', 'or', 'my', 'our', 'your', 'his', 'her', 'their', 'its', 'be', 'is', 'are', 'in', 'on', 'for', 'with', 'as', 'one', 'who', 'which', 'that']);

/** The meaningful words of a gloss: lower-case, parentheticals (e.g. "(Aramaic)") dropped, stopwords removed. */
export function contentWords(en: string): Set<string> {
  const words = en
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .split(/[^\p{L}]+/u)
    .filter((w) => w && !STOPWORDS.has(w));
  return new Set(words);
}

const overlaps = (a: Set<string>, b: Set<string>) => [...a].some((w) => b.has(w));
const rootKey = (root?: string) => (root ?? '').replace(/[^א-ת]/g, '');

function shuffled<T>(items: T[], rng: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Three wrong options for `target`: other words of the same part of speech and a similar frequency rank first, then
 * the same part of speech, then anything. A wrong option never shares a content word with the answer's meaning, nor
 * (when it can be avoided) with another wrong option or the answer's root. If the strict rules cannot fill all slots,
 * the distractor-vs-distractor rule is relaxed first, then the root rule; the answer-overlap rule never is.
 * `pool` is ordered by frequency (most common first); the rank of a word is its position there.
 */
export function pickDistractors(target: QuizLemma, pool: QuizLemma[], rng: () => number = Math.random, count = 3): QuizLemma[] {
  const targetIndex = pool.findIndex((l) => l.id === target.id);
  const targetRank = targetIndex >= 0 ? targetIndex : pool.length;
  const rank = new Map(pool.map((l, i) => [l.id, i]));
  const targetWords = contentWords(target.en);
  const targetRoot = rootKey(target.root);
  const words = new Map(pool.map((l) => [l.id, contentWords(l.en)]));

  const tiers = [
    pool.filter((l) => target.pos && l.pos === target.pos && Math.abs((rank.get(l.id) ?? 0) - targetRank) <= RANK_WINDOW),
    pool.filter((l) => target.pos && l.pos === target.pos),
    pool,
  ].map((tier) => shuffled(tier, rng));

  const out: QuizLemma[] = [];
  const usedHe = new Set([wordKey(target.he)]);
  const usedGloss = new Set([firstGloss(target.en)]);
  const chosenWords = new Set<string>();
  for (let relax = 0; relax <= 2 && out.length < count; relax++) {
    for (const tier of tiers) {
      for (const l of tier) {
        if (out.length === count) return out;
        const he = wordKey(l.he);
        const gloss = firstGloss(l.en);
        const w = words.get(l.id)!;
        if (l.id === target.id || usedHe.has(he) || usedGloss.has(gloss) || out.includes(l)) continue;
        if (overlaps(w, targetWords)) continue;
        if (relax < 1 && overlaps(w, chosenWords)) continue;
        if (relax < 2 && targetRoot && rootKey(l.root) === targetRoot) continue;
        usedHe.add(he);
        usedGloss.add(gloss);
        w.forEach((x) => chosenWords.add(x));
        out.push(l);
      }
    }
  }
  return out;
}

/** The answer plus its distractors in random order. */
export function buildOptions(target: QuizLemma, pool: QuizLemma[], rng: () => number = Math.random): QuizLemma[] {
  return shuffled([target, ...pickDistractors(target, pool, rng)], rng);
}
