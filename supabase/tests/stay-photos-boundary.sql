-- Who may read and write booking photos (20270114000100_stay_photos.sql), proven on a local Postgres with made-up
-- people. Run: supabase/tests/run.sh stay-photos-boundary.sql (refuses any host but 127.0.0.1 / localhost). One
-- transaction, rolled back. Prints only test names and counts.

\set ON_ERROR_STOP 1
begin;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;
create table tests.results (n serial, label text, pass boolean);
grant insert, select on tests.results to anon, authenticated, service_role;
grant usage on sequence tests.results_n_seq to anon, authenticated, service_role;
create function tests.rows(q text) returns int language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;
create function tests.err(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
create function tests.ok(label text, pass boolean) returns void language sql as $$
  insert into tests.results (label, pass) values (label, coalesce(pass, false)) $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;
-- As on Supabase: the API roles may try storage; the policies decide (the stub grants only authenticated)
grant select, insert, update, delete on storage.objects to anon;

-- ── Made-up people ────────────────────────────────────────────────────────────
-- a admin · h hospitality lead · k kitchen lead · m a member · x an explorer
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test', '{"first_name":"Ada"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'h@example.test', '{"first_name":"Hal"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'k@example.test', '{"first_name":"Kim"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'm@example.test', '{"first_name":"Mia"}'),
  ('00000000-0000-0000-0000-0000000000a5', 'x@example.test', '{"first_name":"Xan"}');
insert into public.circles (slug, name) values ('hospitality', 'Hospitality'), ('kitchen', 'Kitchen') on conflict do nothing;
update public.circles set duties = '{hosting}' where slug = 'hospitality';
update public.circles set duties = '{kitchen}' where slug = 'kitchen';
update public.user_profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.user_profiles set role = 'circle_lead', lead_circles = '{hospitality}' where id = '00000000-0000-0000-0000-0000000000a2';
update public.user_profiles set role = 'circle_lead', lead_circles = '{kitchen}' where id = '00000000-0000-0000-0000-0000000000a3';
update public.user_profiles set role = 'member' where id = '00000000-0000-0000-0000-0000000000a4';
update public.stay_settings set ref_prefix = 'TEST';

-- A request with no account (as the booking link makes it) and its booker, then the photo the server keeps
set local role service_role;
insert into public.stays (id, check_in, check_out, source_channel) values ('00000000-0000-0000-0000-0000000000c1', '2027-06-01', '2027-06-05', 'website');
insert into public.stay_people (id, stay_id, is_booker, first_name, email) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', true, 'Tess', 't@example.test');
select tests.ok('server: keeps the photo path on the booker', tests.rows($q$update public.stay_people set photo_path = '00000000-0000-0000-0000-0000000000c1/00000000-0000-0000-0000-0000000000d1.jpg' where id = '00000000-0000-0000-0000-0000000000d1'$q$) = 1);
select tests.ok('server: a path longer than 300 characters is refused', tests.err($q$update public.stay_people set photo_path = repeat('x', 301) where id = '00000000-0000-0000-0000-0000000000d1'$q$) = '23514');
insert into storage.objects (bucket_id, name) values ('stay-photos', '00000000-0000-0000-0000-0000000000c1/00000000-0000-0000-0000-0000000000d1.jpg');
reset role;

-- ── The bucket ────────────────────────────────────────────────────────────────
select tests.ok('bucket: stay-photos is private', (select public from storage.buckets where id = 'stay-photos') = false);

-- ── Who reads the photo ───────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select tests.ok('admin: sees the photo', tests.rows($q$select 1 from storage.objects where bucket_id = 'stay-photos'$q$) = 1);
select tests.ok('admin: reads the booker''s photo path', (select photo_path from public.stay_people where id = '00000000-0000-0000-0000-0000000000d1') is not null);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select tests.ok('hospitality lead: sees the photo', tests.rows($q$select 1 from storage.objects where bucket_id = 'stay-photos'$q$) = 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);
select tests.ok('kitchen lead: does not see it', tests.rows($q$select 1 from storage.objects where bucket_id = 'stay-photos'$q$) = 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
select tests.ok('member: does not see it', tests.rows($q$select 1 from storage.objects where bucket_id = 'stay-photos'$q$) = 0);
select tests.ok('member: does not see the booker''s row either', tests.rows($q$select 1 from public.stay_people where id = '00000000-0000-0000-0000-0000000000d1'$q$) = 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a5', true);
select tests.ok('explorer: does not see it', tests.rows($q$select 1 from storage.objects where bucket_id = 'stay-photos'$q$) = 0);
reset role;
set local role anon;
select tests.ok('visitor (not signed in): does not see it', tests.rows($q$select 1 from storage.objects where bucket_id = 'stay-photos'$q$) = 0);
reset role;

-- ── Nobody writes from a browser ──────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select tests.ok('admin: can''t upload into it from a browser', tests.err($q$insert into storage.objects (bucket_id, name) values ('stay-photos', 'x/y.jpg')$q$) = '42501');
select tests.ok('admin: can''t delete one from a browser', tests.rows($q$delete from storage.objects where bucket_id = 'stay-photos'$q$) = 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
select tests.ok('member: can''t upload into it', tests.err($q$insert into storage.objects (bucket_id, name) values ('stay-photos', 'x/z.jpg')$q$) = '42501');
select tests.ok('member: can''t set a photo path on someone''s stay', tests.rows($q$update public.stay_people set photo_path = 'x' where id = '00000000-0000-0000-0000-0000000000d1'$q$) = 0);
reset role;
set local role anon;
select tests.ok('visitor: can''t upload into it', tests.err($q$insert into storage.objects (bucket_id, name) values ('stay-photos', 'x/w.jpg')$q$) = '42501');
reset role;

-- ── Results ───────────────────────────────────────────────────────────────────
select (case when pass then 'pass  ' else 'FAIL  ' end) || label as result from tests.results order by n;
select count(*) filter (where pass) as passed, count(*) filter (where not pass) as failed from tests.results;
rollback;
