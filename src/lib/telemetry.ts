import { installationId, supabase } from './supabase';

export const USAGE_EVENTS = ['app_open', 'study_start', 'review', 'quiz_answer'] as const;
export type UsageEventType = (typeof USAGE_EVENTS)[number];

export interface UsageEvent {
  type: UsageEventType;
  deckId?: string;
  studyStyle?: 'cards' | 'quiz';
}

let queue: Array<UsageEvent & { occurredAt: string }> = [];
let flushing = false;

/** Queues privacy-preserving, opt-in usage events. No card text, answers, or personal details are sent. */
export function trackUsage(event: UsageEvent, enabled: boolean): void {
  if (!enabled || !supabase) return;
  queue.push({ ...event, occurredAt: new Date().toISOString() });
  if (queue.length >= 10) void flushUsage();
}

export async function flushUsage(): Promise<void> {
  if (flushing || !supabase || queue.length === 0) return;
  flushing = true;
  const events = queue.splice(0, 50);
  try {
    const { error } = await supabase.functions.invoke('record-usage', {
      body: { installationId: installationId(), events },
    });
    if (error) queue.unshift(...events);
  } catch {
    queue.unshift(...events);
  } finally {
    flushing = false;
  }
}

/** Flushes buffered events when the app is backgrounded; safe to call once at startup. */
export function installUsageFlush(): () => void {
  if (typeof window === 'undefined') return () => {};
  const flush = () => void flushUsage();
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
