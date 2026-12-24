import { describe, expect, it } from 'vitest';
import { parseDelimited, parseJsonDeck, swapColumns } from './importers';

describe('parseDelimited', () => {
  it('parses Quizlet TSV with Hebrew first', () => {
    const r = parseDelimited('שָׁלוֹם\tpeace\nמֶלֶךְ\tking\n\n');
    expect(r.heColumn).toBe(0);
    expect(r.cards).toEqual([
      { he: 'שָׁלוֹם', en: 'peace' },
      { he: 'מֶלֶךְ', en: 'king' },
    ]);
    expect(r.warnings).toEqual([]);
  });

  it('parses CSV with quoted commas and Hebrew in column 2', () => {
    const r = parseDelimited('"blessed, praised","בָּרוּךְ"\nking,מֶלֶךְ');
    expect(r.heColumn).toBe(1);
    expect(r.cards).toEqual([
      { he: 'בָּרוּךְ', en: 'blessed, praised' },
      { he: 'מֶלֶךְ', en: 'king' },
    ]);
  });

  it('parses semicolons and skips a header row', () => {
    const r = parseDelimited('Term;Definition\nשָׁלוֹם;peace');
    expect(r.cards).toEqual([{ he: 'שָׁלוֹם', en: 'peace' }]);
  });

  it('warns about rows missing a side', () => {
    const r = parseDelimited('שָׁלוֹם\tpeace\nמֶלֶךְ\t\t');
    expect(r.cards).toHaveLength(1);
    expect(r.warnings).toHaveLength(1);
  });

  it('swapColumns flips the detected columns', () => {
    const r = swapColumns(parseDelimited('שָׁלוֹם\tpeace'));
    expect(r.heColumn).toBe(1);
    expect(r.cards).toEqual([{ he: 'peace', en: 'שָׁלוֹם' }]);
  });
});

describe('parseJsonDeck', () => {
  it('accepts an object with name and cards', () => {
    expect(parseJsonDeck('{"name":"D","cards":[{"he":"א","en":"a"}]}')).toEqual({ name: 'D', cards: [{ he: 'א', en: 'a' }] });
  });
  it('accepts a bare array', () => {
    expect(parseJsonDeck('[{"he":"א","en":"a"}]').cards).toHaveLength(1);
  });
  it('rejects invalid input', () => {
    expect(() => parseJsonDeck('{nope')).toThrow('Invalid JSON');
    expect(() => parseJsonDeck('{"cards":[{"he":"א"}]}')).toThrow(/Card 1/);
    expect(() => parseJsonDeck('{"x":1}')).toThrow(/array/);
  });
});
