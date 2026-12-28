import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const hash = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};
const clean = (value: unknown, max: number) => {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned.length <= max ? cleaned : null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: cors });
  try {
    const body = await req.json();
    const installationId = clean(body.installationId, 160) ?? '';
    const incoming = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
    if (!installationId || !incoming.length) return new Response(JSON.stringify({ error: 'Invalid usage payload.' }), { status: 400, headers: cors });
    const salt = Deno.env.get('REPORT_HASH_SALT');
    if (!salt) throw new Error('REPORT_HASH_SALT is not configured');
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const identity = await hash(`${salt}:${forwarded}:${installationId}`);
    const day = new Date().toISOString().slice(0, 10);
    const now = Date.now();
    const earliest = now - 7 * 24 * 60 * 60 * 1000;
    const latest = now + 5 * 60 * 1000;
    const rows = incoming.flatMap((event: Record<string, unknown>) => {
      const eventType = clean(event.type, 30) ?? '';
      if (!['app_open', 'study_start', 'review', 'quiz_answer'].includes(eventType)) return [];
      const occurred = new Date(clean(event.occurredAt, 40) ?? '');
      if (Number.isNaN(occurred.getTime()) || occurred.getTime() < earliest || occurred.getTime() > latest) return [];
      const deckId = clean(event.deckId, 200);
      const studyStyle = clean(event.studyStyle, 10);
      return [{
        occurred_at: occurred.toISOString(), occurred_on: occurred.toISOString().slice(0, 10), event_type: eventType,
        installation_hash: identity, deck_id: deckId || null,
        study_style: studyStyle === 'cards' || studyStyle === 'quiz' ? studyStyle : null,
      }];
    });
    if (!rows.length) return new Response(JSON.stringify({ ok: true, accepted: 0 }), { headers: cors });
    const { data: allowed, error: limitError } = await admin.rpc('consume_submission_limit', { p_bucket: `usage:${identity}:${day}`, p_limit: 500, p_amount: rows.length });
    if (limitError || !allowed) return new Response(JSON.stringify({ error: 'Usage limit reached.' }), { status: 429, headers: cors });
    const { error } = await admin.from('usage_events').insert(rows);
    if (error) throw error;
    return new Response(JSON.stringify({ ok: true, accepted: rows.length }), { status: 201, headers: cors });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: 'Unable to record usage.' }), { status: 500, headers: cors });
  }
});
