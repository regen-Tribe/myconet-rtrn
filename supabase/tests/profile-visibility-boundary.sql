-- Who may read each section of a profile (20270111000000_profile_visibility.sql), proven on a local Postgres with
-- made-up people. Run: supabase/tests/run.sh profile-visibility-boundary.sql (refuses any host but 127.0.0.1 /
-- localhost). One transaction, rolled back. Prints only test names and counts.
--
-- Member tiers (20270108000000) is real here: its switch is turned on and the team's word (public.presence) puts two
-- people on site, as set_presence would.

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
create function tests.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p::text, ''), true) $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ── Made-up people ────────────────────────────────────────────────────────────
-- o owner (shown) · h hidden owner (switch off) · m extended community · s on site · a team · x explorer
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'o@example.test', '{"first_name":"Oda"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'h@example.test', '{"first_name":"Hux"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'm@example.test', '{"first_name":"Mo"}'),
  ('00000000-0000-0000-0000-0000000000f4', 's@example.test', '{"first_name":"Sol"}'),
  ('00000000-0000-0000-0000-0000000000f5', 'a@example.test', '{"first_name":"Ari"}'),
  ('00000000-0000-0000-0000-0000000000f6', 'x@example.test', '{"first_name":"Xu"}');
update public.user_profiles set role = 'member', approved = true, show_to_members = true
 where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f4');
update public.user_profiles set role = 'member', approved = true, show_to_members = false where id = '00000000-0000-0000-0000-0000000000f2';
update public.user_profiles set role = 'admin', approved = true where id = '00000000-0000-0000-0000-0000000000f5';
update public.user_profiles set headline = 'Soil nerd', city = 'Nowhere' where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2');
update public.community_settings set member_tiers = true;
insert into public.presence (profile_id, presence, note) values
  ('00000000-0000-0000-0000-0000000000f2', 'on_site', 'test: on site'),
  ('00000000-0000-0000-0000-0000000000f4', 'on_site', 'test: on site');

insert into public.user_bio (user_id, skills, interests, values_principles, goals) values
  ('00000000-0000-0000-0000-0000000000f1', '{Composting}', '{Fermentation}', 'Care', 'Cob'),
  ('00000000-0000-0000-0000-0000000000f2', '{Cooking}', '{}', 'Slowness', null),
  ('00000000-0000-0000-0000-0000000000f3', '{Composting}', '{}', null, null);
insert into public.user_offers (user_id, category, title, is_active) values
  ('00000000-0000-0000-0000-0000000000f1', 'Food', 'Workshop', true),
  ('00000000-0000-0000-0000-0000000000f2', 'Food', 'Bread', true);
insert into public.user_requests (user_id, request_text, is_active) values ('00000000-0000-0000-0000-0000000000f1', 'Teach me cob', true);
insert into public.user_growth (user_id, fears, visibility) values ('00000000-0000-0000-0000-0000000000f1', 'Being slow', 'full_members');

update public.community_settings set join_at_once = true;

-- ── Switch off: everything reads as before ────────────────────────────────────
set local role authenticated;
select tests.as_user('00000000-0000-0000-0000-0000000000f6');
select tests.ok('off: an explorer reads every bio, as before', tests.rows('select 1 from public.user_bio') = 3);
select tests.ok('off: an explorer reads every offer, as before', tests.rows('select 1 from public.user_offers') = 2);
select tests.ok('off: Growth for full members hidden from an explorer', tests.rows('select 1 from public.user_growth') = 0);
select tests.as_user('00000000-0000-0000-0000-0000000000f3');
select tests.ok('off: Growth for full members read by a member', tests.rows('select 1 from public.user_growth') = 1);
select tests.ok('off: profile_sections gives a signed-in person every section',
  (select skills = '{Composting}' and 'growth' = any (shown) from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
reset role;
set local role anon;
select tests.as_user(null);
select tests.ok('off: a visitor reads no offers', tests.rows('select 1 from public.user_offers') = 0);
select tests.ok('off: a visitor reads every profile row, as before', tests.rows('select id from public.user_profiles') = 6);
select tests.ok('off: a visitor reads no bios', tests.err('select 1 from public.user_bio') = '42501');
select tests.ok('off: a visitor gets the public card only',
  (select headline = 'Soil nerd' and city is null and skills is null from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
reset role;

-- ── Switch on ─────────────────────────────────────────────────────────────────
update public.community_settings set section_visibility = true;
select tests.ok('Growth answered for full members counts as on site with me',
  (select private.pv_level('00000000-0000-0000-0000-0000000000f1', 'growth') = 'on_site'));

-- Defaults (no choices made): members for everything but Growth
set local role authenticated;
select tests.as_user('00000000-0000-0000-0000-0000000000f3');
select tests.ok('member: reads a shown person''s offers (default members)', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f1'$q$) = 1);
select tests.ok('member: reads no one else''s bio directly', tests.rows('select 1 from public.user_bio') = 1);
select tests.ok('member: reads their own bio', tests.rows($q$select 1 from public.user_bio where user_id = '00000000-0000-0000-0000-0000000000f3'$q$) = 1);
select tests.ok('member: gets a shown person''s skills through profile_sections',
  (select skills = '{Composting}' from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
select tests.ok('member: Growth on site with me is hidden (Oda isn''t on site)', tests.rows('select 1 from public.user_growth') = 0);
select tests.ok('member: no Growth goals through profile_sections',
  (select goals is null and not ('growth' = any (shown)) from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
select tests.ok('member: a hidden person''s offers stay with people on site', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f2'$q$) = 0);
select tests.ok('member: a hidden person''s skills and headline come back empty',
  (select skills is null and headline is null from public.profile_sections(array['00000000-0000-0000-0000-0000000000f2'::uuid])));
select tests.ok('member: can''t read someone else''s choices', tests.rows('select 1 from public.profile_visibility') = 0);
select tests.ok('member: can''t write someone else''s choices',
  tests.err($q$insert into public.profile_visibility (user_id, skills) values ('00000000-0000-0000-0000-0000000000f2', 'anyone')$q$) = '42501');
select tests.ok('member: pill counts are counts only, everyone''s',
  (select people = 2 from public.pill_counts() where pill = 'Composting' and with_pill is null)
   and (select people = 1 from public.pill_counts() where pill = 'Composting' and with_pill = 'Fermentation'));

-- An explorer: members' sections refused
select tests.as_user('00000000-0000-0000-0000-0000000000f6');
select tests.ok('explorer: no offers of members', tests.rows('select 1 from public.user_offers') = 0);
select tests.ok('explorer: no requests of members', tests.rows('select 1 from public.user_requests') = 0);
select tests.ok('explorer: profile_sections gives no skills or headline',
  (select bool_and(skills is null and headline is null) from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid, '00000000-0000-0000-0000-0000000000f2'::uuid])));

-- On site: a hidden person on site shows to someone on site
select tests.as_user('00000000-0000-0000-0000-0000000000f4');
select tests.ok('on site: reads a hidden person''s offers when both are here', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f2'$q$) = 1);
select tests.ok('on site: gets a hidden person''s skills when both are here',
  (select skills = '{Cooking}' from public.profile_sections(array['00000000-0000-0000-0000-0000000000f2'::uuid])));
select tests.ok('on site: no Growth of someone away', tests.rows('select 1 from public.user_growth') = 0);

-- The team: members and on-site sections, never only me
select tests.as_user('00000000-0000-0000-0000-0000000000f5');
select tests.ok('team: reads Growth on site with me', tests.rows('select 1 from public.user_growth') = 1);
select tests.ok('team: reads a hidden person''s offers', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f2'$q$) = 1);

-- The owner changes their choices
select tests.as_user('00000000-0000-0000-0000-0000000000f1');
select tests.ok('owner: Growth can''t be anyone',
  tests.err($q$insert into public.profile_visibility (user_id, growth) values ('00000000-0000-0000-0000-0000000000f1', 'anyone')$q$) = '23514');
select tests.ok('owner: sets offers only me, skills anyone, links anyone, about on site, Growth on site',
  tests.rows($q$insert into public.profile_visibility (user_id, offers, skills, links, about, growth)
                values ('00000000-0000-0000-0000-0000000000f1', 'only_me', 'anyone', 'anyone', 'on_site', 'on_site')$q$) = 1);
select tests.ok('owner: reads their own choices', tests.rows('select 1 from public.profile_visibility') = 1);
select tests.ok('owner: still reads their own offers', tests.rows('select 1 from public.user_offers') = 1);

select tests.as_user('00000000-0000-0000-0000-0000000000f5');
select tests.ok('team: only me is closed to the team too', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f1'$q$) = 0);
select tests.ok('team: only me requests too', tests.rows($q$select 1 from public.user_requests where user_id = '00000000-0000-0000-0000-0000000000f1'$q$) = 0);
select tests.as_user('00000000-0000-0000-0000-0000000000f3');
select tests.ok('member: about on site with me hides the headline and city',
  (select headline is null and city is null and values_principles is null from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
reset role;

set local role anon;
select tests.as_user(null);
select tests.ok('visitor: skills set to anyone come through',
  (select skills = '{Composting}' and 'skills' = any (shown) and headline is null and goals is null
     from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
select tests.ok('visitor: links set to anyone come through, nothing of the hidden person',
  (select count(*) = 1 from public.profile_sections() where 'links' = any (shown)));
select tests.ok('visitor: still no offers', tests.rows('select 1 from public.user_offers') = 0);
select tests.ok('visitor: pill counts refused', tests.err('select * from public.pill_counts()') = '42501');
select tests.ok('visitor: can''t read anyone''s choices', tests.err('select * from public.profile_visibility') = '42501');
reset role;

set local role anon;
select tests.as_user(null);
select tests.ok('visitor: reads the row of someone sharing with anyone', tests.rows($q$select id from public.user_profiles where id = '00000000-0000-0000-0000-0000000000f1'$q$) = 1);
select tests.ok('visitor: no row of someone sharing nothing with anyone', tests.rows($q$select id from public.user_profiles where id = '00000000-0000-0000-0000-0000000000f3'$q$) = 0);
reset role;
set local role authenticated;
select tests.as_user('00000000-0000-0000-0000-0000000000f6');
select tests.ok('explorer: still reads every name (the floor)', tests.rows('select id from public.user_profiles') = 6);
reset role;

-- A hidden person's anyone is capped at on site
set local role authenticated;
select tests.as_user('00000000-0000-0000-0000-0000000000f2');
insert into public.profile_visibility (user_id, offers) values ('00000000-0000-0000-0000-0000000000f2', 'anyone');
reset role;
set local role anon;
select tests.as_user(null);
select tests.ok('visitor: a hidden person''s "anyone" offers stay with people on site', tests.rows('select 1 from public.user_offers') = 0);
select tests.ok('visitor: no row of a hidden person, even with anyone', tests.rows($q$select id from public.user_profiles where id = '00000000-0000-0000-0000-0000000000f2'$q$) = 0);
reset role;

-- Member tiers off: nobody counts as on site, people who joined are members, admins are the team
update public.community_settings set member_tiers = false;
set local role authenticated;
select tests.as_user('00000000-0000-0000-0000-0000000000f4');
select tests.ok('tiers off: a hidden person''s offers aren''t seen as on site', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f2'$q$) = 0);
select tests.as_user('00000000-0000-0000-0000-0000000000f3');
select tests.ok('tiers off: a member still reads a shown person''s members sections',
  (select 'travel' = any (shown) and 'personality' = any (shown) from public.profile_sections(array['00000000-0000-0000-0000-0000000000f1'::uuid])));
select tests.as_user('00000000-0000-0000-0000-0000000000f5');
select tests.ok('tiers off: an admin is the team', tests.rows($q$select 1 from public.user_offers where user_id = '00000000-0000-0000-0000-0000000000f2'$q$) = 1);
reset role;

select label || ': ' || case when pass then 'ok' else 'FAILED' end from tests.results order by n;
select (select count(*) from tests.results where pass) || ' of ' || (select count(*) from tests.results) || ' passed';
rollback;
