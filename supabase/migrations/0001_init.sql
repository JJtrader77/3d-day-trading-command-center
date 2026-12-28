-- Run once in the Supabase SQL editor (or `supabase db push`).
create table public.strategies (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null, category text not null,
  notes text not null default '', rules text not null default '', pine_script text not null default '',
  screenshots jsonb not null default '[]', is_demo boolean not null default false
);
create table public.trades (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  instrument text not null,
  direction text not null check (direction in ('long','short')),
  entry_time timestamptz not null, exit_time timestamptz,
  entry_price double precision not null, exit_price double precision,
  stop_loss double precision, take_profit double precision,
  size double precision not null check (size > 0),
  point_value double precision not null check (point_value > 0),
  fees double precision not null default 0, pnl_override double precision,
  strategy_id uuid references public.strategies(id) on delete set null,
  entry_reason text not null default '', exit_reason text not null default '',
  emotion_before text not null default '', emotion_during text not null default '',
  mistakes jsonb not null default '[]', lessons text not null default '',
  followed_plan boolean, screenshots jsonb not null default '[]', is_demo boolean not null default false
);
create index trades_user_time on public.trades (user_id, entry_time);
create table public.psych_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null, phase text not null check (phase in ('pre','post')),
  ratings jsonb not null, followed_plan text check (followed_plan in ('yes','partly','no')),
  notes text not null default '', is_demo boolean not null default false
);
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  received_at timestamptz not null default now(),
  symbol text not null, action text not null check (action in ('buy','sell','info')),
  price double precision, strategy text not null default '', timeframe text not null default '',
  message text not null default '', source text not null default 'tradingview'
);
create index alerts_user_time on public.alerts (user_id, received_at desc);
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null
);
create table public.webhook_tokens (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);

-- Row level security: every user sees and writes only their own rows.
do $$
declare t text;
begin
  foreach t in array array['strategies','trades','psych_entries','alerts','settings','webhook_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- TradingView cannot send auth headers. This function is the only anonymous write path:
-- it accepts an alert when the caller knows a user's secret token (stored only as SHA-256).
create or replace function public.ingest_alert(
  p_token text, p_symbol text, p_action text, p_price double precision,
  p_strategy text, p_timeframe text, p_message text
) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid; recent int;
begin
  select user_id into uid from public.webhook_tokens
   where token_hash = encode(sha256(convert_to(coalesce(p_token,''), 'UTF8')), 'hex');
  if uid is null then return 'unauthorized'; end if;
  select count(*) into recent from public.alerts where user_id = uid and received_at > now() - interval '1 minute';
  if recent >= 60 then return 'rate_limited'; end if;
  insert into public.alerts (user_id, symbol, action, price, strategy, timeframe, message, source)
  values (uid, left(p_symbol, 32), p_action, p_price, left(coalesce(p_strategy,''), 80), left(coalesce(p_timeframe,''), 16), left(coalesce(p_message,''), 500), 'tradingview');
  return 'ok';
end $$;
revoke all on function public.ingest_alert(text,text,text,double precision,text,text,text) from public;
grant execute on function public.ingest_alert(text,text,text,double precision,text,text,text) to anon, authenticated;

-- Private screenshot storage, one folder per user.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 5242880, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists screenshots_own on storage.objects;
create policy screenshots_own on storage.objects for all to authenticated
  using (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
