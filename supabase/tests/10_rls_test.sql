-- Security tests for roles, RLS policies and triggers.
-- Run with:  ./scripts/test-db.sh   (uses Docker, see README)
-- Every check raises an exception on failure, so psql exits non-zero.
\set ON_ERROR_STOP 1

grant all on all tables in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to authenticated;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'user@test'),
  ('22222222-2222-2222-2222-222222222222', 'officer@test'),
  ('33333333-3333-3333-3333-333333333333', 'other@test');

-- Admin (SQL editor, no JWT) can grant the authority role.
update public.profiles set role = 'authority' where id = '22222222-2222-2222-2222-222222222222';

create or replace function pg_temp.act_as(uid text, r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  perform set_config('request.jwt.claim.role', r, false);
end $$;

create or replace function pg_temp.expect_error(stmt text, label text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL: % (statement succeeded but should have been rejected)', label;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'ok: % (%)', label, sqlerrm;
end $$;

create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FAIL: %', label; end if;
  raise notice 'ok: %', label;
end $$;

-- ── Ordinary user ───────────────────────────────────────────────────────────
set role authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'authenticated');

select pg_temp.expect_error(
  $$update public.profiles set role = 'authority' where id = '11111111-1111-1111-1111-111111111111'$$,
  'user cannot promote themselves');
select pg_temp.check(
  (select role from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'user',
  'user role unchanged');
update public.profiles set city = 'Jaipur' where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.check(
  (select city from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Jaipur',
  'user can still edit their own profile');
select pg_temp.check(not public.is_authority(), 'user is not an authority');

insert into public.sos_alerts (user_id, area_label, lat, lng, risk_score)
  values ('11111111-1111-1111-1111-111111111111', 'Sector 26.84N / 75.56E', 26.84, 75.56, 92);
select pg_temp.expect_error(
  $$insert into public.sos_alerts (user_id, area_label, lat, lng, risk_score)
    values ('33333333-3333-3333-3333-333333333333', 'x', 26.84, 75.56, 92)$$,
  'user cannot file an SOS as someone else');
select pg_temp.expect_error(
  $$insert into public.cctv_alerts (camera_id, type) values ('cam1', 'fall')$$,
  'user cannot insert CCTV alerts');

insert into public.community_reports (user_id, category, title, description, lat, lng, trust)
  values ('11111111-1111-1111-1111-111111111111', 'Harassment', 'Catcalling near gate',
          'Group catcalling near the back gate at night', 26.8438, 75.5628, 'verified');
select pg_temp.check(
  (select trust from public.community_reports where title = 'Catcalling near gate') = 'unverified',
  'client-supplied trust is ignored');
insert into public.community_reports (user_id, category, title, description, lat, lng)
  values ('11111111-1111-1111-1111-111111111111', 'Road Hazard', 'Pothole', 'bad', 26.8438, 75.5628);
select pg_temp.check(
  (select trust from public.community_reports where title = 'Pothole') = 'flagged',
  'low-detail report is flagged');
insert into public.community_reports (user_id, category, title, description, lat, lng)
  select '11111111-1111-1111-1111-111111111111', 'Accident', 'Report ' || g, 'Something happened here today', 26.8, 75.5
  from generate_series(1, 3) g;
select pg_temp.expect_error(
  $$insert into public.community_reports (user_id, category, title, description, lat, lng)
    values ('11111111-1111-1111-1111-111111111111', 'Accident', 'Too many', 'Something happened here today', 26.8, 75.5)$$,
  'sixth report in an hour is rejected');

-- ── Second user corroborates the harassment report ~100 m away ───────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'authenticated');
insert into public.community_reports (user_id, category, title, description, lat, lng)
  values ('33333333-3333-3333-3333-333333333333', 'Harassment', 'Men harassing walkers',
          'Same group harassing women again tonight', 26.8445, 75.5634);
select pg_temp.check(
  (select count(*) from public.community_reports where category = 'Harassment' and trust = 'verified') = 2,
  'independent nearby report verifies both');
select pg_temp.check((select count(*) from public.sos_alerts) = 0, 'users cannot see other users'' SOS alerts');
select pg_temp.check((select count(*) from public.community_reports) = 6, 'signed-in users see all community reports');

-- ── Authority ──────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'authenticated');
select pg_temp.check(public.is_authority(), 'officer is an authority');
select pg_temp.check((select count(*) from public.sos_alerts) = 1, 'officer sees all SOS alerts');
update public.sos_alerts set status = 'acknowledged', handled_by = '22222222-2222-2222-2222-222222222222';
select pg_temp.check((select status from public.sos_alerts) = 'acknowledged', 'officer can acknowledge SOS');

-- ── Vision service (service role) ─────────────────────────────────────────────
reset role;
set role service_role;
select pg_temp.act_as('', 'service_role');
insert into public.cctv_alerts (camera_id, type, track_ids) values ('cam1', 'fall', '{4}');
reset role;

set role authenticated;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'authenticated');
select pg_temp.check((select count(*) from public.cctv_alerts) = 1, 'officer sees CCTV alerts');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'authenticated');
select pg_temp.check((select count(*) from public.cctv_alerts) = 0, 'ordinary users cannot see CCTV alerts');
reset role;

\echo 'ALL DATABASE SECURITY TESTS PASSED'
