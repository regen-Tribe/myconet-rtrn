-- Member tiers (20270108000000_member_tiers.sql), proven on a local Postgres with made-up people: who learns who
-- is on site, the two numbers, the profile's months, and room bookings becoming stays. Run it with
-- supabase/tests/run.sh tiers-boundary.sql. One transaction, rolled back. Prints only test names and counts.

\set ON_ERROR_STOP 1
begin;
set local timezone = 'UTC';   -- as on Supabase

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;
create table tests.results (n serial, label text, pass boolean);
grant insert, select on tests.results to anon, authenticated, service_role;
grant usage on sequence tests.results_n_seq to anon, authenticated, service_role;
create function tests.err(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
create function tests.ok(label text, pass boolean) returns void language sql as $$
  insert into tests.results (label, pass) values (label, coalesce(pass, false)) $$;
-- The community's today, for the dates below (the test's own reader: nobody else may call private functions)
create function tests.today() returns date language sql security definer as $$ select private.community_today() $$;
create function tests.tier(p uuid) returns text language sql security definer as $$ select private.tier_of(p) $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ── Made-up people ────────────────────────────────────────────────────────────
-- a admin · h hospitality lead · m member on a stay today (shown) · d hidden, on a room booking today
-- n placeholder with no real address, on a room booking today · e member, never stayed (shown)
-- p stayed months ago (hidden) · f a room booked for next month · x explorer
insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test', '{"first_name":"Ada"}', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'h@example.test', '{"first_name":"Hal"}', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'm@example.test', '{"first_name":"Mia"}', '{}'),
  ('00000000-0000-0000-0000-00000000000d', 'd@example.test', '{"first_name":"Dov"}', '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.test', '{"first_name":"Eve"}', '{}'),
  ('00000000-0000-0000-0000-00000000000f', 'p@example.test', '{"first_name":"Pat"}', '{}'),
  ('00000000-0000-0000-0000-000000000010', 'f@example.test', '{"first_name":"Fay"}', '{}'),
  ('00000000-0000-0000-0000-000000000011', 'x@example.test', '{"first_name":"Xan"}', '{}'),
  ('00000000-0000-0000-0000-000000000012', 'nia@unclaimed.example.invalid', '{"first_name":"Nia"}', '{"ghost":"true"}');
insert into public.circles (slug, name) values ('hospitality', 'Hospitality') on conflict do nothing;
update public.circles set duties = '{hosting}' where slug = 'hospitality';
update public.user_profiles set avatar_url = 'https://example.test/' || id || '.jpg', username = lower(first_name);
update public.user_profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
update public.user_profiles set role = 'circle_lead', lead_circles = '{hospitality}' where id = '00000000-0000-0000-0000-00000000000b';
update public.user_profiles set role = 'member', show_to_members = true
 where id in ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000e');
update public.user_profiles set role = 'explorer', show_to_members = false
 where id in ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000f',
              '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012');
update public.community_settings set time_zone = 'America/Costa_Rica';

insert into public.booking_items (id, name, category) values
  ('00000000-0000-0000-0000-0000000000a1', 'Room one', 'accommodation'),
  ('00000000-0000-0000-0000-0000000000a2', 'Room two', 'accommodation'),
  ('00000000-0000-0000-0000-0000000000a3', 'Room three', 'accommodation'),
  ('00000000-0000-0000-0000-0000000000a4', 'Drill', 'tools');
-- Room four needs a yes, so a booking of it waits as pending (bookings set the status from the room)
insert into public.booking_items (id, name, category, requires_approval) values
  ('00000000-0000-0000-0000-0000000000a5', 'Room four', 'accommodation', true);

-- Mia's stay, with her child, covering today (from the booking link)
insert into public.stays (id, booker_id, item_id, check_in, check_out, stage) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a1',
   tests.today() - 3, tests.today() + 10, 'on_site');
insert into public.stay_people (stay_id, profile_id, is_booker, first_name, email, is_child, age) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000c', true, 'Mia', 'm@example.test', false, null),
  ('00000000-0000-0000-0000-0000000000b1', null, false, 'Kit', null, true, 6);

-- Room bookings typed in before Stays: Dov and Nia today, Pat months ago, Fay next month, a pending one, a drill
insert into public.bookings (id, item_id, user_id, starts_at, ends_at, status, note) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000d',
   (tests.today() - 20)::timestamp, (tests.today() + 40)::timestamp, 'confirmed', 'From the sheet; shares with Sam'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000012',
   (tests.today() - 2)::timestamp, (tests.today() + 5)::timestamp, 'confirmed', null),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000f',
   (tests.today() - 200)::timestamp, (tests.today() - 120)::timestamp, 'confirmed', null),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000010',
   (tests.today() + 30)::timestamp, (tests.today() + 60)::timestamp, 'confirmed', null),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-000000000011',
   (tests.today() + 90)::timestamp, (tests.today() + 95)::timestamp, 'pending', null),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000e',
   (tests.today() - 1)::timestamp, (tests.today() + 1)::timestamp, 'confirmed', null);
set constraints all immediate;   -- run the deferred follower now (it's off: nothing should happen)

-- ── Off by default ────────────────────────────────────────────────────────────
select tests.ok('off: the switch is off for a community that does nothing', not private.tiers_on());
select tests.ok('off: no numbers', (select count(*) from public.tier_counts()) = 0);
select tests.ok('off: a room booking makes no stay', (select count(*) from public.stays) = 1);

-- ── The import, a dry run first ───────────────────────────────────────────────
select tests.ok('import: the dry run counts and changes nothing',
  (select r->>'on_site' = '2' and r->>'left' = '1' and r->>'coming' = '1' and r->>'with_note' = '1'
          and r->>'pending_left_out' = '1' and r->>'made' = '0' from private.stays_from_bookings(false) r)
  and (select count(*) from public.stays) = 1);
select tests.ok('import: applied, four stays', (select private.stays_from_bookings(true)->>'made') = '4');
select tests.ok('import: a second run makes none', (select private.stays_from_bookings(true)->>'made') = '0');
select tests.ok('import: today''s bookings are On site, the old one Left, next month Fully paid',
  (select string_agg(stage, ',' order by check_in) from public.stays where source_channel = 'bookings') = 'left,on_site,on_site,fully_paid');
select tests.ok('import: no deal note on any import (the guest reads it; Booked before says it)',
  (select count(*) from public.stays where source_channel = 'bookings' and deal_note is not null) = 0);
select tests.ok('import: the stays ahead of today and here now are Booked before (money kept outside), the one that ended isn''t',
  (select string_agg(stage, ',' order by check_in) from public.stays where source_channel = 'bookings' and booked_before) = 'on_site,on_site,fully_paid');
select tests.ok('import: the pending booking and the drill are left out',
  not exists (select 1 from public.stays where booking_id in ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000d6')));
select tests.ok('import: a placeholder with no real address gets no email on the stay',
  (select email is null from public.stay_people where profile_id = '00000000-0000-0000-0000-000000000012'));
select tests.ok('import: a real address is kept',
  (select email = 'd@example.test' from public.stay_people where profile_id = '00000000-0000-0000-0000-00000000000d'));
select tests.ok('import: the booking''s note is in the stay''s log',
  exists (select 1 from public.stay_events e join public.stays s on s.id = e.stay_id
           where s.booking_id = '00000000-0000-0000-0000-0000000000d1' and e.body like '%shares with Sam%'));
select tests.ok('import: nobody became a member', (select role from public.user_profiles where id = '00000000-0000-0000-0000-00000000000d') = 'explorer');

update public.community_settings set member_tiers = true;

-- ── Tiers ─────────────────────────────────────────────────────────────────────
select tests.ok('tier: on a stay today', private.tier_of('00000000-0000-0000-0000-00000000000c') = 'on_site');
select tests.ok('tier: on a room booking today, hidden, an explorer by role', private.tier_of('00000000-0000-0000-0000-00000000000d') = 'on_site');
select tests.ok('tier: joined, never stayed', private.tier_of('00000000-0000-0000-0000-00000000000e') = 'extended');
select tests.ok('tier: stayed before, never joined', private.tier_of('00000000-0000-0000-0000-00000000000f') = 'extended');
select tests.ok('tier: booked for next month', private.tier_of('00000000-0000-0000-0000-000000000010') = 'guest');
select tests.ok('tier: no stay, not joined (a pending booking isn''t a stay)', private.tier_of('00000000-0000-0000-0000-000000000011') = 'explorer');

-- ── Visitors ──────────────────────────────────────────────────────────────────
set local role anon;
select tests.ok('visitor: the two numbers (on site: Mia, her child, Dov, Nia · members: Ada, Hal, Mia, Eve)',
  (select on_site = 4 and members = 4 from public.tier_counts()));
select tests.ok('visitor: can''t ask who is on site', tests.err('select * from public.people_on_site()') = '42501');
select tests.ok('visitor: can''t ask anyone''s months', tests.err($q$select * from public.stayed_months('00000000-0000-0000-0000-00000000000c')$q$) = '42501');
select tests.ok('visitor: can''t run the import', tests.err('select private.stays_from_bookings(false)') = '42501');
select tests.ok('visitor: can''t read stays', tests.err('select 1 from public.stays') = '42501');
reset role;

-- ── Signed in ─────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', true);
select tests.ok('explorer: their tier', (select tier = 'explorer' from public.my_tier()));
select tests.ok('explorer: the numbers', (select on_site = 4 from public.tier_counts()));
select tests.ok('explorer: nobody on site', (select count(*) from public.people_on_site()) = 0);
select tests.ok('explorer: can''t run the import or read a tier', tests.err('select private.stays_from_bookings(false)') = '42501'
  and tests.err($q$select private.tier_of('00000000-0000-0000-0000-00000000000c')$q$) = '42501');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000010', true);
select tests.ok('guest: their tier and arrival', (select tier = 'guest' and next_arrival = tests.today() + 30 from public.my_tier()));
select tests.ok('guest: nobody on site', (select count(*) from public.people_on_site()) = 0);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', true);
select tests.ok('extended: their tier', (select tier = 'extended' from public.my_tier()));
select tests.ok('extended: sees the three adults on site, not the child', (select count(*) from public.people_on_site()) = 3
  and not exists (select 1 from public.people_on_site() where first_name = 'Kit'));
select tests.ok('extended: a shown person in full', (select avatar_url is not null and username = 'mia' and shown from public.people_on_site() where first_name = 'Mia'));
select tests.ok('extended: a hidden person by name only', (select avatar_url is null and username is null and not shown from public.people_on_site() where first_name = 'Dov'));
select tests.ok('extended: a shown person''s months', (select count(*) = 1 and bool_and(now_here) from public.stayed_months('00000000-0000-0000-0000-00000000000c')));
select tests.ok('extended: a hidden person''s months stay hidden', (select count(*) from public.stayed_months('00000000-0000-0000-0000-00000000000f')) = 0);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select tests.ok('on site: their tier and last night', (select tier = 'on_site' and until = tests.today() + 10 from public.my_tier()));
select tests.ok('on site: a hidden person by name and photo, no profile link', (select avatar_url is not null and username is null from public.people_on_site() where first_name = 'Dov'));
select tests.ok('on site: themselves, marked', (select is_me from public.people_on_site() where first_name = 'Mia'));

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', true);
select tests.ok('stayed before: their own months (one stay, ended)',
  (select count(*) = 1 and not bool_or(now_here) and min(from_month) = date_trunc('month', tests.today() - 200)::date
     from public.stayed_months('00000000-0000-0000-0000-00000000000f')));
select tests.ok('stayed before: no future stay counted', (select count(*) from public.stayed_months('00000000-0000-0000-0000-000000000010')) = 0);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select tests.ok('hospitality lead: a hidden person in full', (select username = 'dov' and avatar_url is not null from public.people_on_site() where first_name = 'Dov'));
select tests.ok('hospitality lead: a hidden person''s months', (select count(*) from public.stayed_months('00000000-0000-0000-0000-00000000000f')) = 1);
reset role;

-- ── The team's word over the bookings ─────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', true);
select tests.ok('presence: an explorer can''t say where someone is',
  tests.err($q$select public.set_presence('00000000-0000-0000-0000-00000000000e', 'on_site', 'Lives here')$q$) = '42501');
select tests.ok('presence: an explorer reads none of it', (select count(*) from public.presence) = 0 and (select count(*) from public.presence_log) = 0);
select tests.ok('helpers: an explorer hasn''t joined', not private.viewer_joined());

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select tests.ok('presence: a note is needed', tests.err($q$select public.set_presence('00000000-0000-0000-0000-00000000000e', 'on_site', ' ')$q$) = '22023');
select public.set_presence('00000000-0000-0000-0000-00000000000e', 'on_site', 'Lives on site (team)');
select tests.ok('presence: on site with no booking', tests.tier('00000000-0000-0000-0000-00000000000e') = 'on_site'
  and (select on_site from public.tier_counts()) = 5);
select public.set_presence('00000000-0000-0000-0000-00000000000d', 'away', 'Left early');
select tests.ok('presence: away although a booking covers today', tests.tier('00000000-0000-0000-0000-00000000000d') <> 'on_site'
  and (select on_site from public.tier_counts()) = 4);
select tests.ok('helpers: both on site', private.both_on_site('00000000-0000-0000-0000-00000000000c') is false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select tests.ok('helpers: Mia and Eve are both on site, Mia and Pat aren''t',
  private.both_on_site('00000000-0000-0000-0000-00000000000e') and not private.both_on_site('00000000-0000-0000-0000-00000000000f')
  and private.viewer_joined());
select tests.ok('presence: a member who isn''t on the team can''t read it', (select count(*) from public.presence) = 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select public.set_presence('00000000-0000-0000-0000-00000000000e', 'test', 'Test account');
select tests.ok('presence: a test account is in no number', (select on_site = 3 and members = 3 from public.tier_counts()));
select public.set_presence('00000000-0000-0000-0000-00000000000e', null);
select public.set_presence('00000000-0000-0000-0000-00000000000d', null);
select tests.ok('presence: cleared, the bookings decide again', (select on_site = 4 and members = 4 from public.tier_counts()));
select tests.ok('presence: every change is logged, and the team reads it', (select count(*) from public.presence_log) = 5
  and (select count(*) from public.presence) = 0);
reset role;

-- ── From now on, Bookings and Stays stay in step ──────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into public.bookings (id, item_id, user_id, starts_at, ends_at, status) values
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
   (tests.today() + 50)::timestamp, (tests.today() + 55)::timestamp, 'confirmed');
set constraints all immediate;
reset role;
select tests.ok('follow: a room booked straight in Bookings gets its stay', (select count(*) from public.stays where booking_id = '00000000-0000-0000-0000-0000000000d7') = 1);
set constraints all deferred;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.bookings set ends_at = (tests.today() + 58)::timestamp where id = '00000000-0000-0000-0000-0000000000d7';
set constraints all immediate;
reset role;
select tests.ok('follow: new dates follow', (select check_out = tests.today() + 58 from public.stays where booking_id = '00000000-0000-0000-0000-0000000000d7'));
set constraints all deferred;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.bookings set status = 'cancelled' where id = '00000000-0000-0000-0000-0000000000d7';
set constraints all immediate;
reset role;
select tests.ok('follow: a cancelled booking makes its stay Not coming', (select stage = 'not_coming' from public.stays where booking_id = '00000000-0000-0000-0000-0000000000d7'));
set constraints all deferred;

-- stay_confirm books the room and then sets the stay's booking: no second stay
insert into public.stays (id, booker_id, item_id, check_in, check_out, stage) values
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000a1',
   tests.today() + 70, tests.today() + 80, 'talking');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.ok('follow: an admin confirms a stay', (select (public.stay_confirm('00000000-0000-0000-0000-0000000000b9', 900, 300)).stage = 'confirmed'));
set constraints all immediate;
reset role;
select tests.ok('follow: a stay an admin confirms isn''t doubled',
  (select count(*) from public.stays where booking_id = (select booking_id from public.stays where id = '00000000-0000-0000-0000-0000000000b9')) = 1);
set constraints all deferred;

-- ── The stay is the truth; the room booking is its bed (20270112000000) ───────
-- A stay from the portal follows its bed's new dates
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.bookings set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day'
 where id = (select booking_id from public.stays where id = '00000000-0000-0000-0000-0000000000b9');
set constraints all immediate;
reset role;
select tests.ok('beds: a portal stay follows its bed''s new dates, with a line in its log',
  (select check_in = tests.today() + 71 and check_out = tests.today() + 81 and stage = 'confirmed' from public.stays where id = '00000000-0000-0000-0000-0000000000b9')
  and exists (select 1 from public.stay_events where stay_id = '00000000-0000-0000-0000-0000000000b9' and kind = 'changed' and body like 'Room or dates changed in Bookings%'));
set constraints all deferred;

-- Dates changed on the stay's page (waiting for Confirm) aren't pulled back by a change that doesn't move the bed
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.stays set check_out = tests.today() + 85 where id = '00000000-0000-0000-0000-0000000000b9';
update public.bookings set note = 'Late arrival' where id = (select booking_id from public.stays where id = '00000000-0000-0000-0000-0000000000b9');
set constraints all immediate;
reset role;
select tests.ok('beds: a booking change that doesn''t move the bed leaves the stay''s new dates',
  (select check_out = tests.today() + 85 from public.stays where id = '00000000-0000-0000-0000-0000000000b9'));
set constraints all deferred;

-- Its bed cancelled in Bookings: the portal stay keeps its status and says it has no bed
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.bookings set status = 'cancelled' where id = (select booking_id from public.stays where id = '00000000-0000-0000-0000-0000000000b9');
set constraints all immediate;
reset role;
select tests.ok('beds: a portal stay whose bed is cancelled keeps its status, with a warning',
  (select stage = 'confirmed' from public.stays where id = '00000000-0000-0000-0000-0000000000b9')
  and exists (select 1 from public.stay_events where stay_id = '00000000-0000-0000-0000-0000000000b9' and kind = 'warning' and body like '%no bed now%'));
set constraints all deferred;

-- A stay moved to Cancelled by hand lets its bed go
insert into public.stays (id, booker_id, item_id, check_in, check_out, stage) values
  ('00000000-0000-0000-0000-0000000000ba', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000a3',
   tests.today() + 120, tests.today() + 130, 'talking');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select public.stay_confirm('00000000-0000-0000-0000-0000000000ba', 500, 100);
set constraints all immediate;
set constraints all deferred;
update public.stays set stage = 'not_coming' where id = '00000000-0000-0000-0000-0000000000ba';
set constraints all immediate;
reset role;
select tests.ok('beds: a stay moved to Cancelled lets its bed go',
  (select b.status = 'cancelled' from public.bookings b join public.stays s on s.booking_id = b.id where s.id = '00000000-0000-0000-0000-0000000000ba'));
set constraints all deferred;

-- The bed of a guest already here (brought in from Bookings) cancelled: Departed today, still counted as having stayed
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.bookings set status = 'cancelled' where id = '00000000-0000-0000-0000-0000000000d1';
set constraints all immediate;
reset role;
select tests.ok('beds: an arrived guest''s bed cancelled → Departed today, not Cancelled',
  (select stage = 'left' and check_out = tests.today() from public.stays where booking_id = '00000000-0000-0000-0000-0000000000d1'));
select tests.ok('beds: and they still count as having stayed', tests.tier('00000000-0000-0000-0000-00000000000d') = 'extended');
set constraints all deferred;

-- Departed by hand before the last night: the stay and its bed end today, the old date in the log
insert into public.bookings (id, item_id, user_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000e',
   (tests.today() - 2)::timestamp, (tests.today() + 5)::timestamp);
set constraints all immediate;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.stays set stage = 'left' where booking_id = '00000000-0000-0000-0000-0000000000d9';
set constraints all immediate;
reset role;
select tests.ok('beds: Departed early ends the stay today',
  (select check_out = tests.today() from public.stays where booking_id = '00000000-0000-0000-0000-0000000000d9'));
select tests.ok('beds: and its bed ends today too',
  (select private.booking_day(ends_at) = tests.today() and status = 'confirmed' from public.bookings where id = '00000000-0000-0000-0000-0000000000d9'));
select tests.ok('beds: the old leaving date is in the log',
  exists (select 1 from public.stay_events e join public.stays s on s.id = e.stay_id
           where s.booking_id = '00000000-0000-0000-0000-0000000000d9' and e.data->>'was_check_out' = (tests.today() + 5)::text));
set constraints all deferred;

-- ── A room two stays share (20270114000000) ───────────────────────────────────
-- Two people in one room, one leaving earlier: Departed early keeps the room for the one still here
insert into public.bookings (id, item_id, user_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000db', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000011',
   (tests.today() - 3)::timestamp, (tests.today() + 20)::timestamp);
insert into public.stays (id, booker_id, item_id, check_in, check_out, stage, booking_id) values
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000a2',
   tests.today() - 3, tests.today() + 20, 'on_site', '00000000-0000-0000-0000-0000000000db'),
  ('00000000-0000-0000-0000-0000000000bc', '00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000000a2',
   tests.today() - 3, tests.today() + 10, 'on_site', '00000000-0000-0000-0000-0000000000db');
set constraints all immediate;
select tests.ok('shared: a room two stays share makes no third stay',
  (select count(*) from public.stays where booking_id = '00000000-0000-0000-0000-0000000000db') = 2);
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.stays set stage = 'left' where id = '00000000-0000-0000-0000-0000000000bc';
set constraints all immediate;
reset role;
select tests.ok('shared: Departed early ends that stay today',
  (select check_out = tests.today() from public.stays where id = '00000000-0000-0000-0000-0000000000bc'));
select tests.ok('shared: and the room stays booked for the one still here',
  (select private.booking_day(ends_at) = tests.today() + 20 and status = 'confirmed' from public.bookings where id = '00000000-0000-0000-0000-0000000000db'));
select tests.ok('shared: the log says the room stays booked',
  exists (select 1 from public.stay_events where stay_id = '00000000-0000-0000-0000-0000000000bc' and body like '%room stays booked for the others'));
set constraints all deferred;

-- The shared room moved in Bookings: each stay moves the ends it had in common with the room
insert into public.bookings (id, item_id, user_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000dc', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000011',
   (tests.today() + 300)::timestamp, (tests.today() + 320)::timestamp);
insert into public.stays (id, booker_id, item_id, check_in, check_out, stage, booking_id) values
  ('00000000-0000-0000-0000-0000000000bd', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000a3',
   tests.today() + 300, tests.today() + 320, 'confirmed', '00000000-0000-0000-0000-0000000000dc'),
  ('00000000-0000-0000-0000-0000000000be', '00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000000a3',
   tests.today() + 300, tests.today() + 310, 'confirmed', '00000000-0000-0000-0000-0000000000dc');
set constraints all immediate;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.bookings set starts_at = starts_at + interval '2 days', ends_at = ends_at + interval '2 days'
 where id = '00000000-0000-0000-0000-0000000000dc';
set constraints all immediate;
reset role;
select tests.ok('shared: a room moved in Bookings moves the stay that fills it',
  (select check_in = tests.today() + 302 and check_out = tests.today() + 322 from public.stays where id = '00000000-0000-0000-0000-0000000000bd'));
select tests.ok('shared: and the shorter stay keeps its own last day',
  (select check_in = tests.today() + 302 and check_out = tests.today() + 310 from public.stays where id = '00000000-0000-0000-0000-0000000000be'));
set constraints all deferred;

-- One of two moved to Not coming keeps the room; the last one lets it go
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.stays set stage = 'not_coming' where id = '00000000-0000-0000-0000-0000000000be';
set constraints all immediate;
reset role;
select tests.ok('shared: one of two moved to Cancelled keeps the room booked',
  (select status = 'confirmed' from public.bookings where id = '00000000-0000-0000-0000-0000000000dc')
  and exists (select 1 from public.stay_events where stay_id = '00000000-0000-0000-0000-0000000000be' and body like 'Shares its room%'));
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select public.stay_decline('00000000-0000-0000-0000-0000000000bd', 'test');
set constraints all immediate;
reset role;
select tests.ok('shared: declining the last one lets the room go',
  (select status = 'cancelled' from public.bookings where id = '00000000-0000-0000-0000-0000000000dc'));
set constraints all deferred;

-- A stay made from a bed while the tiers are on, to follow once they're off
insert into public.bookings (id, item_id, user_id, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000da', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000e',
   (tests.today() + 200)::timestamp, (tests.today() + 205)::timestamp);
set constraints all immediate;
set constraints all deferred;

update public.community_settings set member_tiers = false;
insert into public.bookings (id, item_id, user_id, starts_at, ends_at, status) values
  ('00000000-0000-0000-0000-0000000000d8', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000e',
   (tests.today() + 100)::timestamp, (tests.today() + 105)::timestamp, 'confirmed');
set constraints all immediate;
select tests.ok('follow: off, nothing follows', (select count(*) from public.stays where booking_id = '00000000-0000-0000-0000-0000000000d8') = 0);
select tests.ok('off: the tiers say nothing', (select count(*) from public.tier_counts()) = 0);
set constraints all deferred;
update public.bookings set ends_at = (tests.today() + 207)::timestamp where id = '00000000-0000-0000-0000-0000000000da';
set constraints all immediate;
select tests.ok('beds: off, a stay that has a bed still follows it',
  (select check_out = tests.today() + 207 from public.stays where booking_id = '00000000-0000-0000-0000-0000000000da'));

-- ── Results ───────────────────────────────────────────────────────────────────
select (case when pass then 'pass  ' else 'FAIL  ' end) || label as result from tests.results order by n;
select count(*) filter (where pass) as passed, count(*) filter (where not pass) as failed from tests.results;
rollback;
