import type { StudyCard } from '../data';
import { installationId, supabase, supabaseConfigured } from './supabase';

export const REPORT_CATEGORIES = ['translation', 'pronunciation', 'other'] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const reportCategoryLabel: Record<ReportCategory, string> = {
  translation: 'Incorrect translation',
  pronunciation: 'Incorrect pronunciation / audio',
  other: 'Other issue',
};

export interface ReportDraft {
  category: ReportCategory;
  note: string;
  appVersion?: string;
  card: Pick<StudyCard, 'id' | 'he' | 'en' | 'deckId' | 'deckTitle' | 'prayer' | 'forms' | 'ctx'>;
}

export function validateReportDraft(draft: ReportDraft): string | null {
  if (!REPORT_CATEGORIES.includes(draft.category)) return 'Choose the type of issue.';
  if (draft.note.trim().length > 1_500) return 'Please keep the note under 1,500 characters.';
  if (!draft.card.id || !draft.card.he || !draft.card.en) return 'This card is missing information needed for a report.';
  return null;
}

/** Sends one user-submitted content report through the protected Supabase Edge Function. */
export async function submitCardReport(draft: ReportDraft): Promise<void> {
  const problem = validateReportDraft(draft);
  if (problem) throw new Error(problem);
  if (!supabaseConfigured || !supabase) throw new Error('Issue reporting is not configured yet. Please try again after the next app update.');

  const { error } = await supabase.functions.invoke('submit-card-report', {
    body: {
      category: draft.category,
      note: draft.note.trim(),
      installationId: installationId(),
      card: {
        id: draft.card.id,
        he: draft.card.he,
        en: draft.card.en,
        deckId: draft.card.deckId,
        deckTitle: draft.card.deckTitle,
        prayer: draft.card.prayer,
        forms: draft.card.forms?.slice(0, 12) ?? [],
        context: draft.card.ctx
          ? { word: draft.card.ctx.word, before: draft.card.ctx.before, after: draft.card.ctx.after, en: draft.card.ctx.en }
          : null,
        appVersion: draft.appVersion ?? 'unknown',
      },
    },
  });
  if (error) throw new Error(error.message || 'Unable to send the report. Please try again.');
}
