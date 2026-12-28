import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HebrewText } from '../components/HebrewText';
import { Loading, Panel } from '../components/Controls';
import { reportCategoryLabel, type ReportCategory } from '../lib/reports';
import { supabase, supabaseConfigured } from '../lib/supabase';

type ReportStatus = 'new' | 'reviewing' | 'fixed' | 'closed';
type ReportRow = {
  id: string;
  created_at: string;
  category: ReportCategory;
  note: string;
  card_id: string;
  card_he: string;
  card_en: string;
  deck_id: string;
  deck_title: string;
  prayer: string;
  context: { word?: string; before?: string; after?: string; en?: string } | null;
  app_version: string | null;
  status: ReportStatus;
  admin_note: string;
};
type EventRow = { occurred_on: string; event_type: string; installation_hash: string; deck_id: string | null; study_style: string | null };

const button = 'min-h-11 rounded-lg border border-navy/30 px-4 font-medium text-navy active:bg-navy/5 disabled:opacity-50';
const input = 'min-h-11 rounded-lg border border-navy/30 bg-white px-3 text-base';
const fmt = (iso: string) => new Date(iso).toLocaleString();
const sinceDay = () => {
  const day = new Date();
  day.setDate(day.getDate() - 29);
  return day.toISOString().slice(0, 10);
};

function Login({ onSession }: { onSession: (s: Session) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const signIn = async () => {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error || !data.session) setMessage(error?.message ?? 'Unable to sign in.');
    else onSession(data.session);
  };
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md items-center p-4">
      <Panel className="w-full space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">SiddurCards dashboard</h1>
          <p className="mt-1 text-sm text-gray-600">Sign in with an administrator account.</p>
        </div>
        <label className="block text-sm font-medium">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1 w-full`} /></label>
        <label className="block text-sm font-medium">Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} mt-1 w-full`} /></label>
        {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
        <button type="button" disabled={busy || !email || !password} onClick={() => void signIn()} className="min-h-11 w-full rounded-lg bg-navy px-4 font-medium text-white disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>
      </Panel>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <Panel><div className="text-3xl font-bold text-navy">{value.toLocaleString()}</div><div className="text-sm text-gray-600">{label}</div></Panel>;
}

function Dashboard({ session }: { session: Session }) {
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [status, setStatus] = useState('');
  const [filter, setFilter] = useState<'all' | ReportStatus>('all');
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setStatus('');
    const [membership, reportResult, eventResult] = await Promise.all([
      supabase.from('admin_users').select('user_id').eq('user_id', session.user.id).maybeSingle(),
      supabase.from('card_reports').select('id,created_at,category,note,card_id,card_he,card_en,deck_id,deck_title,prayer,context,app_version,status,admin_note').order('created_at', { ascending: false }).limit(300),
      supabase.from('usage_events').select('occurred_on,event_type,installation_hash,deck_id,study_style').gte('occurred_on', sinceDay()).order('occurred_on', { ascending: false }).limit(10_000),
    ]);
    if (!membership.data) {
      setStatus('This account is not authorized for the SiddurCards dashboard. Add its user ID to admin_users in Supabase.');
      setReports([]);
      setEvents([]);
      return;
    }
    if (reportResult.error || eventResult.error) {
      setStatus(reportResult.error?.message ?? eventResult.error?.message ?? 'Unable to load dashboard data.');
      setReports([]);
      setEvents([]);
      return;
    }
    setReports((reportResult.data ?? []) as ReportRow[]);
    setEvents((eventResult.data ?? []) as EventRow[]);
  }, [session.user.id]);

  useEffect(() => { void load(); }, [load]);

  const updateReport = async (report: ReportRow, patch: Partial<Pick<ReportRow, 'status' | 'admin_note'>>) => {
    if (!supabase) return;
    setSaving(report.id);
    const { error } = await supabase.from('card_reports').update(patch).eq('id', report.id);
    setSaving(null);
    if (error) setStatus(error.message);
    else setReports((rows) => rows?.map((r) => (r.id === report.id ? { ...r, ...patch } : r)) ?? rows);
  };

  const summary = useMemo(() => {
    const rows = events ?? [];
    return {
      active: new Set(rows.map((r) => r.installation_hash)).size,
      opens: rows.filter((r) => r.event_type === 'app_open').length,
      sessions: rows.filter((r) => r.event_type === 'study_start').length,
      reviews: rows.filter((r) => r.event_type === 'review' || r.event_type === 'quiz_answer').length,
      openReports: (reports ?? []).filter((r) => r.status === 'new' || r.status === 'reviewing').length,
    };
  }, [events, reports]);
  const visibleReports = (reports ?? []).filter((r) => filter === 'all' || r.status === filter);

  if (!reports || !events) return <main className="mx-auto max-w-6xl p-4"><Loading /></main>;
  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-navy">SiddurCards dashboard</h1><p className="text-sm text-gray-600">Anonymous usage for the last 30 days and incoming card reports.</p></div>
        <div className="flex gap-2"><button type="button" onClick={() => void load()} className={button}>Refresh</button><button type="button" onClick={() => void supabase?.auth.signOut()} className={button}>Sign out</button></div>
      </header>
      {status && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{status}</p>}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Metric label="Active installations" value={summary.active} />
        <Metric label="App opens" value={summary.opens} />
        <Metric label="Study sessions" value={summary.sessions} />
        <Metric label="Reviews" value={summary.reviews} />
        <Metric label="Open reports" value={summary.openReports} />
      </section>
      <Panel>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-navy">Card reports</h2><label className="text-sm">Status <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="ml-1 rounded border border-navy/30 bg-white px-2 py-1"><option value="all">All</option><option value="new">New</option><option value="reviewing">Reviewing</option><option value="fixed">Fixed</option><option value="closed">Closed</option></select></label></div>
        {visibleReports.length === 0 ? <p className="py-6 text-center text-sm text-gray-500">No reports match this filter yet.</p> : <ul className="space-y-4">{visibleReports.map((r) => (
          <li key={r.id} className="rounded-xl border border-navy/10 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-medium text-navy">{reportCategoryLabel[r.category]}</div><div className="text-xs text-gray-500">{fmt(r.created_at)} · {r.deck_title} · {r.prayer}</div></div><select aria-label="Report status" value={r.status} disabled={saving === r.id} onChange={(e) => void updateReport(r, { status: e.target.value as ReportStatus })} className="min-h-10 rounded-lg border border-navy/30 bg-white px-2 text-sm"><option value="new">New</option><option value="reviewing">Reviewing</option><option value="fixed">Fixed</option><option value="closed">Closed</option></select></div>
            <div className="mt-3 rounded-lg bg-parchment p-3"><HebrewText text={r.card_he} showNiqqud className="text-2xl" /><p className="mt-1 text-sm text-gray-700">{r.card_en}</p>{r.note && <p className="mt-3 whitespace-pre-wrap text-sm"><b>User note:</b> {r.note}</p>}</div>
            {r.context?.en && <p className="mt-2 text-xs text-gray-500">Context: {r.context.en}</p>}
            <label className="mt-3 block text-sm font-medium">Private resolution note<textarea defaultValue={r.admin_note} onBlur={(e) => e.target.value !== r.admin_note && void updateReport(r, { admin_note: e.target.value.slice(0, 3000) })} rows={2} className="mt-1 w-full rounded-lg border border-navy/30 p-2 text-base" placeholder="What was checked or changed?" /></label>
          </li>
        ))}</ul>}
      </Panel>
    </main>
  );
}

export default function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!supabaseConfigured) return <main className="mx-auto flex min-h-dvh max-w-xl items-center p-4"><Panel><h1 className="text-2xl font-bold text-navy">SiddurCards dashboard</h1><p className="mt-2 text-gray-700">The dashboard is ready, but Supabase has not been configured for this deployment yet.</p></Panel></main>;
  return session ? <Dashboard session={session} /> : <Login onSession={setSession} />;
}
