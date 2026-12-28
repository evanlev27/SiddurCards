import { describe, expect, it } from 'vitest';
import { validateReportDraft } from './reports';

const draft = {
  category: 'translation' as const,
  note: 'The gloss should be more precise.',
  card: { id: 'l:test', he: 'שָׁלוֹם', en: 'peace', deckId: 'test', deckTitle: 'Test', prayer: 'Test' },
};

describe('validateReportDraft', () => {
  it('accepts a complete report with an optional note', () => {
    expect(validateReportDraft(draft)).toBeNull();
    expect(validateReportDraft({ ...draft, note: '' })).toBeNull();
  });

  it('rejects a note over the public submission limit', () => {
    expect(validateReportDraft({ ...draft, note: 'x'.repeat(1501) })).toMatch(/1,500/);
  });

  it('rejects incomplete card metadata', () => {
    expect(validateReportDraft({ ...draft, card: { ...draft.card, en: '' } })).toMatch(/missing information/);
  });
});
