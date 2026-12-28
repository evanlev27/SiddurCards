import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** A missing configuration keeps the learner app fully usable, just without reporting/analytics. */
export const supabaseConfigured = Boolean(url && publishableKey);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, publishableKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

const INSTALLATION_KEY = 'siddurcards-installation-id';

/** Random, local-only identifier used for anonymous aggregate counts and basic report de-duplication. */
export function installationId(): string {
  if (typeof localStorage === 'undefined') return 'server';
  const saved = localStorage.getItem(INSTALLATION_KEY);
  if (saved) return saved;
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(INSTALLATION_KEY, id);
  return id;
}
