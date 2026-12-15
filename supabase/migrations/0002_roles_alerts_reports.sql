-- Suraksha360 — roles, persisted alerts and community reports
-- Run AFTER supabase/schema.sql, in the Supabase SQL editor.
--
-- Adds:
--   * profiles.role ('user' | 'authority') + a guard so users cannot promote themselves
--   * public.is_authority() helper used by RLS policies
--   * sos_alerts       — anonymised SOS escalations (replaces the in-memory authority feed)
--   * cctv_alerts      — fall / fight events written by the vision service (service role only)
--   * community_reports — persisted, server-moderated community reports
--   * Realtime publication for all three tables

-- Roles ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists role text not null default 'user'
  check (role in ('user', 'authority'));

-- Owners may update their own profile row, so without this guard anyone could
-- set role = 'authority' from the browser. Only the SQL editor / service role
-- (requests that are not 'anon' or 'authenticated') may change roles.
create or replace function public.protect_profile_role()
returns trigger as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.role := 'user';
    elsif new.role is distinct from old.role then
      raise exception 'role can only be changed by an administrator';
    end if;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before insert or update on public.profiles
  for each row execute procedure public.protect_profile_role();

create or replace function public.is_authority()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'authority');
$$;

-- Promote an officer (run in the SQL editor):
--   update public.profiles set role = 'authority'
--   where id = (select id from auth.users where email = 'officer@example.com');

-- SOS alerts ------------------------------------------------------------------
-- Deliberately carries no name / phone: only what dispatch triage needs.
create table if not exists public.sos_alerts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users (id) on delete cascade,
  area_label text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  risk_score integer not null check (risk_score between 0 and 100),
  status text not null default 'new' check (status in ('new', 'acknowledged', 'resolved')),
  handled_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

alter table public.sos_alerts enable row level security;

drop policy if exists "Users create their own SOS alerts" on public.sos_alerts;
create policy "Users create their own SOS alerts" on public.sos_alerts
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users see their own SOS alerts; authorities see all" on public.sos_alerts;
create policy "Users see their own SOS alerts; authorities see all" on public.sos_alerts
  for select using (auth.uid() = user_id or public.is_authority());
drop policy if exists "Authorities update SOS alerts" on public.sos_alerts;
create policy "Authorities update SOS alerts" on public.sos_alerts
  for update using (public.is_authority()) with check (public.is_authority());

create index if not exists sos_alerts_created_at_idx on public.sos_alerts (created_at desc);

-- CCTV alerts -------------------------------------------------------------------
-- No insert policy: only the vision service (service-role key) can write.
create table if not exists public.cctv_alerts (
  id uuid primary key default uuid_generate_v4(),
  camera_id text not null,
  type text not null check (type in ('fall', 'fight')),
  track_ids integer[] not null default '{}',
  occurred_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'acknowledged', 'resolved')),
  handled_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

alter table public.cctv_alerts enable row level security;

drop policy if exists "Authorities read CCTV alerts" on public.cctv_alerts;
create policy "Authorities read CCTV alerts" on public.cctv_alerts
  for select using (public.is_authority());
drop policy if exists "Authorities update CCTV alerts" on public.cctv_alerts;
create policy "Authorities update CCTV alerts" on public.cctv_alerts
  for update using (public.is_authority()) with check (public.is_authority());

create index if not exists cctv_alerts_occurred_at_idx on public.cctv_alerts (occurred_at desc);

-- Community reports ---------------------------------------------------------------
create table if not exists public.community_reports (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in (
    'Harassment', 'Broken Streetlights', 'Road Hazard', 'Unsafe Area',
    'Accident', 'Suspicious Activity', 'Police Patrol', 'Medical Emergency'
  )),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) <= 2000),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  image_data_url text check (image_data_url is null or char_length(image_data_url) <= 1500000),
  trust text not null default 'unverified' check (trust in ('unverified', 'verified', 'flagged')),
  created_at timestamptz not null default now()
);

alter table public.community_reports enable row level security;

drop policy if exists "Signed-in users read community reports" on public.community_reports;
create policy "Signed-in users read community reports" on public.community_reports
  for select using (auth.role() = 'authenticated');
drop policy if exists "Users create their own community reports" on public.community_reports;
create policy "Users create their own community reports" on public.community_reports
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users delete their own reports; authorities moderate" on public.community_reports;
create policy "Users delete their own reports; authorities moderate" on public.community_reports
  for delete using (auth.uid() = user_id or public.is_authority());
drop policy if exists "Authorities moderate community reports" on public.community_reports;
create policy "Authorities moderate community reports" on public.community_reports
  for update using (public.is_authority()) with check (public.is_authority());

create index if not exists community_reports_created_at_idx on public.community_reports (created_at desc);

-- Trust scoring and rate limiting run in the database, so a modified client
-- cannot mark its own report as verified or flood the map.
--   * description under 10 characters               -> flagged
--   * same category within ~300 m in the last 24 h  -> verified (and the earlier one too)
--   * more than 5 reports per user per hour          -> rejected
create or replace function public.score_community_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count integer;
  corroborated boolean;
begin
  select count(*) into recent_count
  from public.community_reports
  where user_id = new.user_id and created_at > now() - interval '1 hour';
  if recent_count >= 5 then
    raise exception 'Too many reports — please wait before submitting another';
  end if;

  -- ~300 m: 0.0027 degrees latitude; longitude scaled by cos(lat).
  select exists (
    select 1 from public.community_reports r
    where r.category = new.category
      and r.user_id <> new.user_id
      and r.created_at > now() - interval '24 hours'
      and abs(r.lat - new.lat) < 0.0027
      and abs(r.lng - new.lng) < 0.0027 / greatest(cos(radians(new.lat)), 0.01)
  ) into corroborated;

  if char_length(trim(new.description)) < 10 then
    new.trust := 'flagged';
  elsif corroborated then
    new.trust := 'verified';
    update public.community_reports r
      set trust = 'verified'
      where r.category = new.category
        and r.trust = 'unverified'
        and r.created_at > now() - interval '24 hours'
        and abs(r.lat - new.lat) < 0.0027
        and abs(r.lng - new.lng) < 0.0027 / greatest(cos(radians(new.lat)), 0.01);
  else
    new.trust := 'unverified';
  end if;
  return new;
end;
$$;

drop trigger if exists community_reports_score on public.community_reports;
create trigger community_reports_score
  before insert on public.community_reports
  for each row execute procedure public.score_community_report();

-- Realtime ----------------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.sos_alerts;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.cctv_alerts;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.community_reports;
  exception when duplicate_object then null;
  end;
end $$;
