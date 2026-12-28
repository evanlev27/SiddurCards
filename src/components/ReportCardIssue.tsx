import { useState } from 'react';
import type { StudyCard } from '../data';
import { REPORT_CATEGORIES, reportCategoryLabel, submitCardReport, type ReportCategory } from '../lib/reports';

export function ReportCardIssue({ card }: { card: StudyCard }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ReportCategory>('translation');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const close = () => {
    if (state === 'sending') return;
    setOpen(false);
    setState('idle');
    setMessage('');
  };
  const send = async () => {
    setState('sending');
    setMessage('');
    try {
      await submitCardReport({ category, note, card, appVersion: __BUILD_ID__ });
      setState('sent');
      setMessage('Thank you — your report has been sent for review.');
      setNote('');
    } catch (e) {
      setState('error');
      setMessage(e instanceof Error ? e.message : 'Unable to send the report.');
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="report-card"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="ml-auto min-h-9 rounded-lg px-2 text-xs font-medium text-gray-500 underline decoration-gray-300 underline-offset-2 active:text-navy"
      >
        Report issue
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-navy/40 p-3 sm:items-center sm:justify-center" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onPointerCancel={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="report-title" className="text-lg font-semibold text-navy">Report an issue</h2>
                <p className="mt-1 text-sm text-gray-600">This includes the card and prayer context so it can be fixed.</p>
              </div>
              <button type="button" aria-label="Close report form" onClick={close} className="min-h-10 min-w-10 rounded-lg text-xl text-navy">×</button>
            </div>
            <fieldset className="mt-4 space-y-2">
              <legend className="text-sm font-medium">What is the issue?</legend>
              {REPORT_CATEGORIES.map((kind) => (
                <label key={kind} className="flex min-h-10 items-center gap-2 rounded-lg border border-navy/10 px-3 text-sm">
                  <input type="radio" name={`report-${card.id}`} value={kind} checked={category === kind} onChange={() => setCategory(kind)} />
                  {reportCategoryLabel[kind]}
                </label>
              ))}
            </fieldset>
            <label className="mt-4 block text-sm font-medium" htmlFor={`report-note-${card.id}`}>
              Note <span className="font-normal text-gray-500">(optional)</span>
            </label>
            <textarea
              id={`report-note-${card.id}`}
              value={note}
              maxLength={1500}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tell us what looks or sounds wrong."
              rows={4}
              className="mt-1 w-full rounded-lg border border-navy/30 p-3 text-base"
            />
            <div className="mt-1 text-right text-xs text-gray-500">{note.length} / 1,500</div>
            {message && <p role={state === 'error' ? 'alert' : 'status'} className={`mt-3 text-sm ${state === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>{message}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={close} className="min-h-11 rounded-lg border border-navy/30 px-4 font-medium text-navy">{state === 'sent' ? 'Done' : 'Cancel'}</button>
              {state !== 'sent' && <button type="button" disabled={state === 'sending'} onClick={() => void send()} className="min-h-11 rounded-lg bg-navy px-4 font-medium text-white disabled:opacity-50">{state === 'sending' ? 'Sending…' : 'Send report'}</button>}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
