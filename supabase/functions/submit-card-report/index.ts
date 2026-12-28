import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const text = (value: unknown, max: number) => {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned.length <= max ? cleaned : null;
};
const hash = async (value: string) => {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: cors });
  try {
    const body = await req.json();
    const category = text(body.category, 30) ?? '';
    const note = text(body.note, 1500);
    const installationId = text(body.installationId, 160) ?? '';
    const card = body.card && typeof body.card === 'object' ? body.card : {};
    const cardId = text(card.id, 200) ?? '';
    const cardHe = text(card.he, 1000) ?? '';
    const cardEn = text(card.en, 2000) ?? '';
    const deckId = text(card.deckId, 200) ?? '';
    const deckTitle = text(card.deckTitle, 500) ?? '';
    const prayer = text(card.prayer, 500) ?? '';
    if (!['translation', 'pronunciation', 'other'].includes(category) || note === null || !installationId || !cardId || !cardHe || !cardEn || !deckId || !deckTitle || !prayer) {
      return new Response(JSON.stringify({ error: 'Invalid report.' }), { status: 400, headers: cors });
    }
    const salt = Deno.env.get('REPORT_HASH_SALT');
    if (!salt) throw new Error('REPORT_HASH_SALT is not configured');
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const identity = await hash(`${salt}:${forwarded}:${installationId}`);
    const hour = new Date().toISOString().slice(0, 13);
    const { data: allowed, error: limitError } = await admin.rpc('consume_submission_limit', { p_bucket: `report:${identity}:${hour}`, p_limit: 8, p_amount: 1 });
    if (limitError || !allowed) return new Response(JSON.stringify({ error: 'Too many reports from this device. Please try again later.' }), { status: 429, headers: cors });
    const forms = Array.isArray(card.forms) ? card.forms.map((x: unknown) => text(x, 1000)).filter((x): x is string => Boolean(x)).slice(0, 12) : [];
    const context = card.context && typeof card.context === 'object' ? {
      word: text(card.context.word, 1000) ?? '', before: text(card.context.before, 2000) ?? '', after: text(card.context.after, 2000) ?? '', en: text(card.context.en, 3000) ?? '',
    } : null;
    const { error } = await admin.from('card_reports').insert({
      category, note, card_id: cardId, card_he: cardHe, card_en: cardEn, deck_id: deckId, deck_title: deckTitle, prayer,
      forms, context, app_version: text(card.appVersion, 100), installation_hash: identity,
    });
    if (error) throw error;
    return new Response(JSON.stringify({ ok: true }), { status: 201, headers: cors });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: 'Unable to submit report.' }), { status: 500, headers: cors });
  }
});
