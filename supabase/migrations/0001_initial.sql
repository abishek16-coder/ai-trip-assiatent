-- ---------------------------------------------------------------------------
-- Roamwise — AI Trip Planner: initial Supabase schema
--
-- Run this whole file once in the Supabase SQL Editor (Dashboard > SQL Editor
-- > New query > paste > Run), or with `supabase db push` if you use the CLI.
-- Safe to re-run: tables, indexes, policies and functions are created
-- conditionally / replaced.
--
-- Security model:
--   * The Next.js server talks to Postgres with the service-role key
--     (server-only env var). That key bypasses RLS, and every query in
--     src/lib/store.ts is additionally scoped by the authenticated uid.
--   * Row Level Security is enabled on every table. Authenticated browser
--     clients using the public anon key can only read/write rows they own.
--   * rate_limits has RLS enabled with no policies; counters are only
--     incremented through the security-definer function consume_rate_limit,
--     which is executable by service_role only.
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ------------------------------- Trips -------------------------------------
create table if not exists public.trips (
  id text primary key,
  owner_uid uuid not null references auth.users (id) on delete cascade,
  title text not null,
  source text not null,
  summary text not null,
  input jsonb not null,
  days jsonb not null,
  ai_budget jsonb not null,
  budget jsonb not null,
  places jsonb not null default '[]'::jsonb,
  skipped_places jsonb not null default '[]'::jsonb,
  routes jsonb not null default '[]'::jsonb,
  share_token text unique,
  share_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trips_owner_created_idx on public.trips (owner_uid, created_at desc);

-- ------------------------------- Shares ------------------------------------
-- One revocable share link per trip. Read publicly only through the server
-- (service role) at /share/[token]; direct browser access stays owner-only.
create table if not exists public.shares (
  token text primary key,
  trip_id text not null references public.trips (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists shares_trip_idx on public.shares (trip_id);

-- ------------------------------ Bookings -----------------------------------
create table if not exists public.bookings (
  id text primary key,
  reference_id text not null unique,
  trip_id text not null references public.trips (id) on delete cascade,
  uid uuid not null references auth.users (id) on delete cascade,
  name text not null,
  phone text not null,
  email text not null,
  travellers integer not null check (travellers between 1 and 20),
  preferred_dates text not null,
  notes text not null default '',
  consent boolean not null default true,
  status text not null default 'new',
  email_status text not null default 'pending',
  email_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookings_trip_idx on public.bookings (trip_id);
create index if not exists bookings_uid_created_idx on public.bookings (uid, created_at desc);

-- ------------------------------ Rate limits --------------------------------
create table if not exists public.rate_limits (
  bucket_key text primary key,
  count integer not null default 0,
  window_start bigint not null,
  expires_at timestamptz not null
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.trips enable row level security;
alter table public.shares enable row level security;
alter table public.bookings enable row level security;
alter table public.rate_limits enable row level security;

-- Trips: owners only.
drop policy if exists "trips_select_own" on public.trips;
create policy "trips_select_own" on public.trips
  for select to authenticated
  using ((select auth.uid()) = owner_uid);

drop policy if exists "trips_insert_own" on public.trips;
create policy "trips_insert_own" on public.trips
  for insert to authenticated
  with check ((select auth.uid()) = owner_uid);

drop policy if exists "trips_update_own" on public.trips;
create policy "trips_update_own" on public.trips
  for update to authenticated
  using ((select auth.uid()) = owner_uid)
  with check ((select auth.uid()) = owner_uid);

drop policy if exists "trips_delete_own" on public.trips;
create policy "trips_delete_own" on public.trips
  for delete to authenticated
  using ((select auth.uid()) = owner_uid);

-- Shares: owners can manage links for their own trips.
drop policy if exists "shares_select_own" on public.shares;
create policy "shares_select_own" on public.shares
  for select to authenticated
  using (
    exists (
      select 1 from public.trips t
      where t.id = shares.trip_id and t.owner_uid = (select auth.uid())
    )
  );

drop policy if exists "shares_insert_own" on public.shares;
create policy "shares_insert_own" on public.shares
  for insert to authenticated
  with check (
    exists (
      select 1 from public.trips t
      where t.id = shares.trip_id and t.owner_uid = (select auth.uid())
    )
  );

drop policy if exists "shares_delete_own" on public.shares;
create policy "shares_delete_own" on public.shares
  for delete to authenticated
  using (
    exists (
      select 1 from public.trips t
      where t.id = shares.trip_id and t.owner_uid = (select auth.uid())
    )
  );

-- Bookings: a traveller can only see/manage requests they created.
drop policy if exists "bookings_select_own" on public.bookings;
create policy "bookings_select_own" on public.bookings
  for select to authenticated
  using ((select auth.uid()) = uid);

drop policy if exists "bookings_insert_own" on public.bookings;
create policy "bookings_insert_own" on public.bookings
  for insert to authenticated
  with check (
    (select auth.uid()) = uid
    and exists (
      select 1 from public.trips t
      where t.id = bookings.trip_id and t.owner_uid = (select auth.uid())
    )
  );

drop policy if exists "bookings_update_own" on public.bookings;
create policy "bookings_update_own" on public.bookings
  for update to authenticated
  using ((select auth.uid()) = uid)
  with check ((select auth.uid()) = uid);

-- rate_limits intentionally has RLS enabled and no policies: no direct
-- browser access. Only the function below (and the service role) may use it.

-- ---------------------------------------------------------------------------
-- Atomic fixed-window rate limiter
-- Returns one row: allowed, remaining, retry_after_seconds.
-- ---------------------------------------------------------------------------
create or replace function public.consume_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_ms bigint
)
returns table (allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_now_ms bigint := (extract(epoch from v_now) * 1000)::bigint;
  v_window_start bigint := (v_now_ms / greatest(p_window_ms, 1)) * greatest(p_window_ms, 1);
  v_window_end_ms bigint := v_window_start + greatest(p_window_ms, 1);
  v_count integer;
begin
  -- Ensure a row exists for this bucket/window, resetting old windows.
  insert into public.rate_limits as rl (bucket_key, count, window_start, expires_at)
  values (p_bucket, 0, v_window_start, to_timestamp(v_window_end_ms / 1000.0))
  on conflict (bucket_key) do update
    set count = case when rl.window_start = excluded.window_start then rl.count else 0 end,
        window_start = excluded.window_start,
        expires_at = excluded.expires_at;

  -- Increment only while under the limit (single atomic statement).
  update public.rate_limits
     set count = count + 1
   where bucket_key = p_bucket
     and count < p_limit
  returning count into v_count;

  if v_count is null then
    return query
      select false, 0, greatest(1, ceil((v_window_end_ms - v_now_ms) / 1000.0)::integer);
  else
    return query
      select true, greatest(0, p_limit - v_count), 0;
  end if;
end;
$$;

-- Only the server-side service role may call the limiter function.
revoke all on function public.consume_rate_limit(text, integer, bigint) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, bigint) to service_role;

-- Table privileges (RLS above is the real gate for authenticated/anon).
grant select, insert, update, delete on public.trips, public.shares, public.bookings to authenticated;
grant select, insert, update, delete on public.trips, public.shares, public.bookings, public.rate_limits to service_role;
revoke all on public.rate_limits from anon, authenticated;
