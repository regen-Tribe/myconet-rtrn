-- An admin changes a booked stay's dates (20270125000000_stay_change_dates.sql), proven on a local Postgres with
-- made-up people. Run it with supabase/tests/run.sh stay-dates-boundary.sql (it refuses any host but 127.0.0.1 /
-- localhost). Everything happens in one transaction that is rolled back. Prints only test names and counts.

\set ON_ERROR_STOP 1
begin;
-- The bookings → stays trigger is deferred to commit; here it fires after each statement, as it would at commit
set constraints all immediate;
-- "Today" as the community has it (no time zone set: UTC), whatever the machine running this says
set local timezone = 'UTC';

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;
create table tests.results (n serial, label text, pass boolean);
grant insert, select on tests.results to anon, authenticated, service_role;
grant usage on sequence tests.results_n_seq to anon, authenticated, service_role;
create function tests.err(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
create function tests.ok(label text, pass boolean) returns void language sql as $$
  insert into tests.results (label, pass) values (label, coalesce(pass, false)) $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ── Made-up people, rooms, stays and their room bookings ──────────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test', '{"first_name":"Ada"}'),
  ('00000000-0000-0000-0000-00000000000b', 'h@example.test', '{"first_name":"Hal"}'),
  ('00000000-0000-0000-0000-00000000000d', 'm@example.test', '{"first_name":"Mia"}'),
  ('00000000-0000-0000-0000-00000000000f', 'o@example.test', '{"first_name":"Oli"}'),
  ('00000000-0000-0000-0000-000000000010', 'g@example.test', '{"first_name":"Gus"}');
insert into public.circles (slug, name) values ('hospitality', 'Hospitality') on conflict do nothing;
update public.circles set duties = '{hosting}' where slug = 'hospitality';
update public.user_profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
update public.user_profiles set role = 'circle_lead', lead_circles = '{hospitality}' where id = '00000000-0000-0000-0000-00000000000b';
update public.user_profiles set role = 'member' where id in ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000f',
  '00000000-0000-0000-0000-000000000010');

-- The seed runs as the admin (bookings_guard lets an admin move a booking)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into public.booking_items (id, name, category, requires_approval) values
  ('00000000-0000-0000-0000-0000000000a1', 'Room one', 'accommodation', false),
  ('00000000-0000-0000-0000-0000000000a2', 'Shared room', 'accommodation', false),
  ('00000000-0000-0000-0000-0000000000a3', 'Room three', 'accommodation', false);
insert into public.bookings (id, item_id, user_id, starts_at, ends_at, note) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000d', '2027-03-01 00:00Z', '2027-03-20 00:00Z', 'Stay 1'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000f', '2027-03-20 00:00Z', '2027-03-30 00:00Z', 'Stay 2'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000d', '2027-04-01 00:00Z', '2027-04-10 00:00Z', 'Stays 3 and 4'),
  ('00000000-0000-0000-0000-0000000000e5', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000010',
     ((current_date - 10)::timestamp at time zone 'UTC'), ((current_date + 5)::timestamp at time zone 'UTC'), 'Stay 5');
-- s1 and s2 back to back in Room one; s3 and s4 share a room; s5 is on site now; s6 is still a request
insert into public.stays (id, booker_id, item_id, booking_id, check_in, check_out, stage, source_channel) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', '2027-03-01', '2027-03-20', 'fully_paid', 'website'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e2', '2027-03-20', '2027-03-30', 'deposit_paid', 'website'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e3', '2027-04-01', '2027-04-10', 'fully_paid', 'website'),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e3', '2027-04-01', '2027-04-10', 'fully_paid', 'website'),
  ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000e5', current_date - 10, current_date + 5, 'on_site', 'website'),
  ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-00000000000f', null, null, '2027-05-01', '2027-05-05', 'new', 'website');

create function tests.stay(p uuid) returns text language sql as $$ select check_in || '/' || check_out || '/' || stage from public.stays where id = p $$;
create function tests.room(p uuid) returns text language sql as $$ select (starts_at at time zone 'UTC')::date || '/' || (ends_at at time zone 'UTC')::date from public.bookings where id = p $$;

-- ── Who may ───────────────────────────────────────────────────────────────────
set local role anon;
select tests.ok('visitor: cannot change dates', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-03-01', '2027-03-10')$q$) = '42501');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
select tests.ok('the guest: cannot change their own dates', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-03-01', '2027-03-10')$q$) = '42501');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select tests.ok('hospitality lead: cannot change dates', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-03-01', '2027-03-10')$q$) = '42501');
select tests.ok('nothing moved', tests.stay('00000000-0000-0000-0000-0000000000b1') = '2027-03-01/2027-03-20/fully_paid');

-- ── An admin ──────────────────────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.ok('admin: leaving before arriving is refused', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-03-10', '2027-03-10')$q$) = '22023');
select tests.ok('admin: a request (not booked yet) is refused', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b6', '2027-05-01', '2027-05-09')$q$) = '22023');

select tests.ok('admin: shortens a paid stay', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-03-01', '2027-03-10')$q$) = 'ok');
select tests.ok('  the stay ends on the new day', tests.stay('00000000-0000-0000-0000-0000000000b1') = '2027-03-01/2027-03-10/fully_paid');
select tests.ok('  its room booking ends with it', tests.room('00000000-0000-0000-0000-0000000000e1') = '2027-03-01/2027-03-10');
select tests.ok('  the log says so', exists (select 1 from public.stay_events where stay_id = '00000000-0000-0000-0000-0000000000b1' and kind = 'changed' and body like 'Dates changed: 1 Mar–20 Mar → 1 Mar–10 Mar%'));

select tests.ok('admin: extending into the next guest''s nights is refused', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-03-01', '2027-03-25')$q$) = '23P01');
select tests.ok('  and nothing moved', tests.stay('00000000-0000-0000-0000-0000000000b1') = '2027-03-01/2027-03-10/fully_paid'
  and tests.room('00000000-0000-0000-0000-0000000000e1') = '2027-03-01/2027-03-10');
select tests.ok('admin: extends up to the next guest''s arrival (back to back)', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b1', '2027-02-25', '2027-03-20')$q$) = 'ok'
  and tests.room('00000000-0000-0000-0000-0000000000e1') = '2027-02-25/2027-03-20');

-- A shared room: stretched or shortened to cover everyone, the others keep their dates
select tests.ok('admin: extends one of two in a shared room', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b3', '2027-04-01', '2027-04-15')$q$) = 'ok');
select tests.ok('  the room covers the longer stay', tests.room('00000000-0000-0000-0000-0000000000e3') = '2027-04-01/2027-04-15');
select tests.ok('  the other stay keeps its dates', tests.stay('00000000-0000-0000-0000-0000000000b4') = '2027-04-01/2027-04-10/fully_paid');
select tests.ok('admin: shortens one of two in a shared room', tests.err($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b3', '2027-04-01', '2027-04-05')$q$) = 'ok');
select tests.ok('  the room stays booked for the other', tests.room('00000000-0000-0000-0000-0000000000e3') = '2027-04-01/2027-04-10'
  and tests.stay('00000000-0000-0000-0000-0000000000b4') = '2027-04-01/2027-04-10/fully_paid');

-- Moving a room in Bookings still moves its stay (the trigger skips only the room this function is moving)
update public.bookings set ends_at = '2027-03-28 00:00Z' where id = '00000000-0000-0000-0000-0000000000e2';
select tests.ok('Bookings: a room moved there still moves its stay', tests.stay('00000000-0000-0000-0000-0000000000b2') = '2027-03-20/2027-03-28/deposit_paid');

-- Someone on site who already left
select tests.ok('admin: on site, arriving after today is refused', tests.err(format($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b5', %L, %L)$q$, current_date + 1, current_date + 5)) = '22023');
select tests.ok('admin: on site, left two days ago', tests.err(format($q$select public.stay_change_dates('00000000-0000-0000-0000-0000000000b5', %L, %L)$q$, current_date - 10, current_date - 2)) = 'ok');
select tests.ok('  moves to Departed, the stay and its room ending that day',
  tests.stay('00000000-0000-0000-0000-0000000000b5') = (current_date - 10) || '/' || (current_date - 2) || '/left'
  and tests.room('00000000-0000-0000-0000-0000000000e5') = (current_date - 10) || '/' || (current_date - 2));

-- Safe to run again
reset role;
\i supabase/migrations/20270125000000_stay_change_dates.sql
select tests.ok('the migration runs again', true);

-- ── Results ───────────────────────────────────────────────────────────────────
select (case when pass then 'pass  ' else 'FAIL  ' end) || label as result from tests.results order by n;
select count(*) filter (where pass) as passed, count(*) filter (where not pass) as failed from tests.results;
rollback;
