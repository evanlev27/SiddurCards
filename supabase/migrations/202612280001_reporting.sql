-- SiddurCards reporting and privacy-first aggregate analytics.
-- Apply with: supabase db push (after linking the project) or in the Supabase SQL editor.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.card_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  category text not null check (category in ('translation', 'pronunciation', 'other')),
  note text not null default '' check (char_length(note) <= 1500),
  card_id text not null check (char_length(card_id) between 1 and 200),
  card_he text not null check (char_length(card_he) between 1 and 1000),
  card_en text not null check (char_length(card_en) between 1 and 2000),
  deck_id text not null check (char_length(deck_id) between 1 and 200),
  deck_title text not null check (char_length(deck_title) between 1 and 500),
  prayer text not null check (char_length(prayer) between 1 and 500),
  forms jsonb not null default '[]'::jsonb,
  context jsonb,
  app_version text,
  installation_hash text not null,
  status text not null default 'new' check (status in ('new', 'reviewing', 'fixed', 'closed')),
  admin_note text not null default '' check (char_length(admin_note) <= 3000)
);

create index if not exists card_reports_created_at_idx on public.card_reports (created_at desc);
create index if not exists card_reports_status_idx on public.card_reports (status, created_at desc);

create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  occurred_on date not null,
  event_type text not null check (event_type in ('app_open', 'study_start', 'review', 'quiz_answer')),
  installation_hash text not null,
  deck_id text,
  study_style text check (study_style in ('cards', 'quiz'))
);

create index if not exists usage_events_day_idx on public.usage_events (occurred_on desc, event_type);
create index if not exists usage_events_installation_idx on public.usage_events (installation_hash, occurred_on desc);

-- The Edge Functions consume these server-side only; regular clients have no table policy.
create table if not exists public.submission_rate_limits (
  bucket text primary key,
  count integer not null check (count >= 0),
  updated_at timestamptz not null default now()
);

create or replace function public.is_siddurcards_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

-- Atomically consumes a positive number of tokens from a named rate-limit bucket.
create or replace function public.consume_submission_limit(p_bucket text, p_limit integer, p_amount integer default 1)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  affected integer;
begin
  if p_limit < 1 or p_amount < 1 or p_amount > p_limit then
    return false;
  end if;
  insert into public.submission_rate_limits as limits (bucket, count, updated_at)
  values (p_bucket, p_amount, now())
  on conflict (bucket) do update
    set count = limits.count + p_amount, updated_at = now()
    where limits.count <= p_limit - p_amount;
  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;

alter table public.admin_users enable row level security;
alter table public.card_reports enable row level security;
alter table public.usage_events enable row level security;
alter table public.submission_rate_limits enable row level security;

create policy "admins can see themselves" on public.admin_users
  for select to authenticated using (user_id = auth.uid());
create policy "admins can read reports" on public.card_reports
  for select to authenticated using (public.is_siddurcards_admin());
create policy "admins can update reports" on public.card_reports
  for update to authenticated using (public.is_siddurcards_admin()) with check (public.is_siddurcards_admin());
create policy "admins can read usage" on public.usage_events
  for select to authenticated using (public.is_siddurcards_admin());

revoke all on table public.submission_rate_limits from anon, authenticated;
revoke all on function public.consume_submission_limit(text, integer, integer) from public;
grant execute on function public.consume_submission_limit(text, integer, integer) to service_role;

-- RLS policies restrict access, while these grants allow the intended roles to reach
-- the tables. Edge Functions use service_role; the maintainer dashboard uses authenticated.
grant usage on schema public to service_role, authenticated;
grant insert on table public.card_reports to service_role;
grant insert on table public.usage_events to service_role;
grant select on table public.admin_users to authenticated;
grant select, update on table public.card_reports to authenticated;
grant select on table public.usage_events to authenticated;
