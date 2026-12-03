-- Who may read and change stays (20270104000000_stays.sql), proven on a local Postgres with made-up people.
-- Run it with supabase/tests/run.sh (it refuses any host but 127.0.0.1 / localhost). Everything happens in one
-- transaction that is rolled back, so the database is left as it was. Prints only test names and counts.

\set ON_ERROR_STOP 1
begin;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;
create table tests.results (n serial, label text, pass boolean);
grant insert, select on tests.results to anon, authenticated, service_role;
grant usage on sequence tests.results_n_seq to anon, authenticated, service_role;

-- How many rows a statement touched (RLS hides rows: 0), or an error's code
create function tests.rows(q text) returns int language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;
create function tests.err(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
create function tests.ok(label text, pass boolean) returns void language sql as $$
  insert into tests.results (label, pass) values (label, coalesce(pass, false)) $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ── The server's first write, before anything else runs ───────────────────────
-- Postgres keeps a trigger's compiled expressions for the rest of the transaction, so once the seed below has run
-- private.stays_guard() as the owner, a missing grant no longer shows. That hid a live bug (service_role had no
-- usage on the private schema, and new_stay_ref() was revoked from it: no stay could be saved; fixed by
-- 20270107000000). So the service role touches every stays trigger first, here, then it's rolled back.
savepoint first_touch;
set local role service_role;
select tests.err($q$insert into public.stays (check_in, check_out, source_channel) values ('2027-06-01', '2027-06-05', 'website')$q$) as svc_stay \gset
select coalesce((select id::text from public.stays order by created_at desc limit 1), '00000000-0000-0000-0000-000000000000') as svc_id \gset
select tests.err(format($q$insert into public.stay_events (stay_id, kind, body) values (%L, 'created', 'first touch')$q$, :'svc_id')) as svc_event,
       tests.err(format($q$insert into public.stay_staff (stay_id, next_step) values (%L, 'Call')$q$, :'svc_id')) as svc_staff,
       tests.err(format($q$insert into public.stay_payments (stay_id, amount, claimed_at) values (%L, 100, now())$q$, :'svc_id')) as svc_payment,
       tests.err($q$insert into public.stay_incoming_payments (message_id) values ('first-touch')$q$) as svc_incoming \gset
rollback to savepoint first_touch;
select tests.ok('server, first write of the session: saves a stay (stays_guard, new_stay_ref)', :'svc_stay' = 'ok');
select tests.ok('server, first write of the session: logs an event', :'svc_event' = 'ok');
select tests.ok('server, first write of the session: sets a next step', :'svc_staff' = 'ok');
select tests.ok('server, first write of the session: records "I paid"', :'svc_payment' = 'ok');
select tests.ok('server, first write of the session: keeps a Wise email', :'svc_incoming' = 'ok');
select tests.ok('server: no non-definer function calls one the server or members may not run', not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace, pg_proc r join pg_namespace rn on rn.oid = r.pronamespace
  where n.nspname in ('public', 'private') and not p.prosecdef and rn.nspname = 'private'
    and (not has_function_privilege('service_role', r.oid, 'execute') or not has_function_privilege('authenticated', r.oid, 'execute'))
    and p.prosrc ~ ('private\.' || r.proname || '\s*\(')));

-- ── Made-up people ────────────────────────────────────────────────────────────
-- a admin · h hospitality lead · k kitchen lead · m booker · c companion · o another member · g general manager · x explorer
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test', '{"first_name":"Ada"}'),
  ('00000000-0000-0000-0000-00000000000b', 'h@example.test', '{"first_name":"Hal"}'),
  ('00000000-0000-0000-0000-00000000000c', 'k@example.test', '{"first_name":"Kim"}'),
  ('00000000-0000-0000-0000-00000000000d', 'm@example.test', '{"first_name":"Mia"}'),
  ('00000000-0000-0000-0000-00000000000e', 'c@example.test', '{"first_name":"Cal"}'),
  ('00000000-0000-0000-0000-00000000000f', 'o@example.test', '{"first_name":"Oli"}'),
  ('00000000-0000-0000-0000-000000000010', 'g@example.test', '{"first_name":"Gus"}'),
  ('00000000-0000-0000-0000-000000000011', 'x@example.test', '{"first_name":"Xan"}');
insert into public.circles (slug, name) values ('hospitality', 'Hospitality'), ('kitchen', 'Kitchen') on conflict do nothing;
update public.circles set duties = '{hosting}' where slug = 'hospitality';
update public.circles set duties = '{kitchen}' where slug = 'kitchen';
update public.user_profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
update public.user_profiles set role = 'circle_lead', lead_circles = '{hospitality}' where id = '00000000-0000-0000-0000-00000000000b';
update public.user_profiles set role = 'circle_lead', lead_circles = '{kitchen}' where id = '00000000-0000-0000-0000-00000000000c';
update public.user_profiles set role = 'member' where id in ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000e',
  '00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-000000000010');
update public.stay_settings set ref_prefix = 'TEST',
  general_managers = '{00000000-0000-0000-0000-000000000010}';

insert into public.booking_items (id, name, category, requires_approval) values
  ('00000000-0000-0000-0000-0000000000a1', 'Room one', 'accommodation', true),
  ('00000000-0000-0000-0000-0000000000a2', 'Room two', 'accommodation', true);

-- s1: Mia's stay (with Cal), from the booking link; s2: a request whose link was never opened; s3: wants Room one too
insert into public.stays (id, booker_id, item_id, check_in, check_out, source_channel) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000a1', '2027-03-01', '2027-03-20', 'instagram'),
  ('00000000-0000-0000-0000-0000000000b2', null, null, '2027-04-01', '2027-04-08', 'website'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-0000000000a1', '2027-03-10', '2027-03-15', null);
insert into public.stay_people (id, stay_id, profile_id, is_booker, first_name, email) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000d', true, 'Mia', 'm@example.test'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000e', false, 'Cal', 'c@example.test'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b2', null, true, 'Zed', 'z@example.test'),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000000f', true, 'Oli', 'o@example.test');
insert into public.stay_links (hash, person_id) values (repeat('a', 64), '00000000-0000-0000-0000-0000000000c1'), (repeat('b', 64), '00000000-0000-0000-0000-0000000000c3');
insert into public.stay_request_log (kind, email_hash) values ('request', repeat('c', 64));
insert into public.stay_people (stay_id, first_name, is_child, age) values ('00000000-0000-0000-0000-0000000000b1', 'Little one', true, 6);
insert into public.stay_contacts (person_id, phone) values ('00000000-0000-0000-0000-0000000000c1', '+50688887777');
insert into public.stay_emergency (person_id, name, phone) values ('00000000-0000-0000-0000-0000000000c1', 'Someone', '+1555000');
insert into public.stay_staff (stay_id, next_step, next_step_on) values ('00000000-0000-0000-0000-0000000000b1', 'Call', '2027-02-01');
insert into public.stay_payments (id, stay_id, kind, amount, claimed_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', 'deposit', 500, now());
insert into public.stay_events (stay_id, kind) values ('00000000-0000-0000-0000-0000000000b1', 'created');
insert into public.stay_incoming_payments (id, message_id, amount, currency, sender, reference) values
  ('00000000-0000-0000-0000-0000000000e1', 'gmail-1', 500, 'USD', 'Someone Sender', 'rent');

select tests.ok('the database gives each stay a TEST reference', (select bool_and(ref ~ '^TEST-[1-9][0-9]{3}$') from public.stays));
select tests.ok('references are unique', (select count(distinct ref) = count(*) from public.stays));

-- ── A visitor (no account) ────────────────────────────────────────────────────
set local role anon;
select tests.ok('visitor: stays refused', tests.err('select * from public.stays') = '42501');
select tests.ok('visitor: people refused', tests.err('select * from public.stay_people') = '42501');
select tests.ok('visitor: Wise emails refused', tests.err('select * from public.stay_incoming_payments') = '42501');
select tests.ok('visitor: confirm refused', tests.err($q$select public.stay_confirm('00000000-0000-0000-0000-0000000000b1', 1, 1)$q$) = '42501');
reset role;

-- ── Mia, the booker ───────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
select tests.ok('booker: reads only her own stay', (select count(*) from public.stays) = 1);
select tests.ok('booker: reads the people on it', (select count(*) from public.stay_people) = 3);
select tests.ok('booker: no phone or arrival details', (select count(*) from public.stay_contacts) = 0);
select tests.ok('booker: no emergency contacts', (select count(*) from public.stay_emergency) = 0);
select tests.ok('booker: no next step', (select count(*) from public.stay_staff) = 0);
select tests.ok('booker: cannot set a guest type', tests.rows($q$update public.stay_staff set guest_type = 'event'$q$) = 0);
select tests.ok('booker: no payments table (the server shows hers)', (select count(*) from public.stay_payments) = 0);
select tests.ok('booker: no log', (select count(*) from public.stay_events) = 0);
select tests.ok('booker: no private-link hashes, not even her own', tests.err('select * from public.stay_links') = '42501');
select tests.ok('booker: no request log', tests.err('select * from public.stay_request_log') = '42501');
select tests.ok('booker: no Wise emails', (select count(*) from public.stay_incoming_payments) = 0);
select tests.ok('booker: no settings', (select count(*) from public.stay_settings) = 0);
select tests.ok('booker: cannot change her stay directly', tests.rows($q$update public.stays set total_amount = 1 where id = '00000000-0000-0000-0000-0000000000b1'$q$) = 0);
select tests.ok('booker: cannot add a stay directly', tests.err($q$insert into public.stays (booker_id) values ('00000000-0000-0000-0000-00000000000d')$q$) = '42501');
select tests.ok('booker: cannot add herself a payment', tests.err($q$insert into public.stay_payments (stay_id, amount) values ('00000000-0000-0000-0000-0000000000b1', 1)$q$) = '42501');
select tests.ok('booker: cannot confirm', tests.err($q$select public.stay_confirm('00000000-0000-0000-0000-0000000000b1', 1, 1)$q$) = '42501');
select tests.ok('booker: cannot run the clean-up', tests.err($q$select public.stays_forget_due()$q$) = '42501');
select tests.ok('booker: cannot promote anyone', tests.err($q$select public.stays_promote('00000000-0000-0000-0000-00000000000d')$q$) = '42501');
select tests.ok('booker: cannot look up who has an account', tests.err($q$select * from public.stays_profile_by_email('o@example.test')$q$) = '42501');
select tests.ok('booker: cannot check a payment', tests.err($q$select public.stay_payment_check('00000000-0000-0000-0000-0000000000d1')$q$) = '42501');

-- ── Cal, on Mia's stay ────────────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', true);
select tests.ok('companion: reads the stay he is on', (select count(*) from public.stays) = 1);

-- ── Oli, another member, and Xan, an explorer ─────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', true);
select tests.ok('member: reads only his own stay', (select count(*) from public.stays) = 1
  and (select id from public.stays) = '00000000-0000-0000-0000-0000000000b3');
select tests.ok('member: does not see the people on others'' stays', (select count(*) from public.stay_people) = 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', true);
select tests.ok('explorer: reads no stays', (select count(*) from public.stays) = 0);

-- ── Kim, lead of another circle ───────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select tests.ok('other circle lead: reads no stays', (select count(*) from public.stays) = 0);
select tests.ok('other circle lead: no contacts', (select count(*) from public.stay_contacts) = 0);
select tests.ok('other circle lead: cannot move a stage', tests.rows($q$update public.stays set stage = 'talking'$q$) = 0);

-- ── Gus, the general manager ──────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000010', true);
select tests.ok('general manager: reads emergency contacts', (select count(*) from public.stay_emergency) = 1);
select tests.ok('general manager: nothing else of stays', (select count(*) from public.stay_contacts) = 0);

-- ── Hal, the hospitality lead ─────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select tests.ok('host: reads every stay', (select count(*) from public.stays) = 3);
select tests.ok('host: reads phones and arrival details', (select count(*) from public.stay_contacts) = 1);
select tests.ok('host: reads payments and the log', (select count(*) from public.stay_payments) = 1 and (select count(*) from public.stay_events) >= 1);
select tests.ok('host: no emergency contacts', (select count(*) from public.stay_emergency) = 0);
select tests.ok('host: reads the settings', (select count(*) from public.stay_settings) = 1);
select tests.ok('host: New to Talking', tests.rows($q$update public.stays set stage = 'talking' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = 1);
select tests.ok('host: Talking to Call booked', tests.rows($q$update public.stays set stage = 'call_booked' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = 1);
select tests.ok('host: back to New', tests.rows($q$update public.stays set stage = 'new' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = 1);
select tests.ok('host: cannot confirm by moving the stage', tests.err($q$update public.stays set stage = 'confirmed' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = '42501');
select tests.ok('host: cannot decline by moving the stage', tests.err($q$update public.stays set stage = 'not_coming' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = '42501');
select tests.ok('host: cannot set the total', tests.err($q$update public.stays set total_amount = 900 where id = '00000000-0000-0000-0000-0000000000b1'$q$) = '42501');
select tests.ok('host: cannot change the room', tests.err($q$update public.stays set item_id = '00000000-0000-0000-0000-0000000000a2' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = '42501');
select tests.ok('host: cannot add a stay', tests.err($q$insert into public.stays (check_in) values ('2027-01-01')$q$) = '42501');
select tests.ok('host: cannot delete a stay', tests.rows($q$delete from public.stays$q$) = 0);
select tests.ok('host: cannot confirm', tests.err($q$select public.stay_confirm('00000000-0000-0000-0000-0000000000b1', 1000, 500)$q$) = '42501');
select tests.ok('host: cannot decline', tests.err($q$select public.stay_decline('00000000-0000-0000-0000-0000000000b1')$q$) = '42501');
select tests.ok('host: cannot check a payment', tests.err($q$select public.stay_payment_check('00000000-0000-0000-0000-0000000000d1')$q$) = '42501');
select tests.ok('host: cannot mark a payment checked by hand', tests.rows($q$update public.stay_payments set checked_at = now()$q$) = 0);
select tests.ok('host: cannot change a phone', tests.rows($q$update public.stay_contacts set phone = '+15550001111'$q$) = 0);
select tests.ok('host: writes a note', tests.err($q$insert into public.stay_events (stay_id, kind, body) values ('00000000-0000-0000-0000-0000000000b1', 'note', 'Talked on WhatsApp')$q$) = 'ok');
select tests.ok('host: the note is signed with her name, whatever she sends', (select by from public.stay_events where kind = 'note') = '00000000-0000-0000-0000-00000000000b');
select tests.ok('host: cannot log a confirmation', tests.err($q$insert into public.stay_events (stay_id, kind) values ('00000000-0000-0000-0000-0000000000b1', 'confirmed')$q$) = '42501');
select tests.ok('host: cannot rewrite the log', tests.rows($q$update public.stay_events set body = 'x'$q$) = 0);
select tests.ok('host: sets the next step', tests.rows($q$update public.stay_staff set next_step = 'Send the Meet link', next_step_on = '2027-02-02' where stay_id = '00000000-0000-0000-0000-0000000000b1'$q$) = 1);
select tests.ok('host: adds a next step', tests.err($q$insert into public.stay_staff (stay_id, next_step) values ('00000000-0000-0000-0000-0000000000b2', 'Wait for the link')$q$) = 'ok');
select tests.ok('host: moves a stay back to Lead and on to Applied (Miro''s statuses)', tests.rows($q$update public.stays set stage = 'lead' where id = '00000000-0000-0000-0000-0000000000b2' and stage in ('new','talking','call_booked')$q$) = 1
  and tests.rows($q$update public.stays set stage = 'new' where id = '00000000-0000-0000-0000-0000000000b2'$q$) = 1);
select tests.ok('host: cannot approve a lead', tests.err($q$update public.stays set stage = 'confirmed' where id = '00000000-0000-0000-0000-0000000000b2'$q$) = '42501');
select tests.ok('host: sets the guest type and a role (the team''s sheet)', tests.rows($q$update public.stay_staff set guest_type = 'volunteer', role = 'Kitchen' where stay_id = '00000000-0000-0000-0000-0000000000b1'$q$) = 1);
select tests.ok('host: an unknown guest type is refused', tests.err($q$update public.stay_staff set guest_type = 'vip' where stay_id = '00000000-0000-0000-0000-0000000000b1'$q$) = '23514');
select tests.ok('host: cannot look up who has an account', tests.err($q$select * from public.stays_profile_by_email('o@example.test')$q$) = '42501');
select tests.ok('host: no private-link hashes', tests.err('select * from public.stay_links') = '42501');
select tests.ok('host: reads money with no stay found', (select count(*) from public.stay_incoming_payments) = 1);
select tests.ok('host: cannot set it aside (admins only)', tests.rows($q$update public.stay_incoming_payments set set_aside_at = now()$q$) = 0);
select tests.ok('host: cannot add one', tests.err($q$insert into public.stay_incoming_payments (message_id) values ('x')$q$) = '42501');
select tests.ok('host: cannot change the settings', tests.rows($q$update public.stay_settings set ref_prefix = 'XX'$q$) = 0);

-- ── Ada, an admin ─────────────────────────────────────────────────────────────
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.ok('admin: confirms with the deal', (select stage from public.stay_confirm('00000000-0000-0000-0000-0000000000b1', 1000, 500, 3, null, 'https://wise.com/pay/r/example')) = 'confirmed');
select tests.ok('admin: the Wise link is kept with the stay', (select pay_link from public.stays where id = '00000000-0000-0000-0000-0000000000b1') = 'https://wise.com/pay/r/example');
select tests.ok('admin: confirming books the room for the booker', (select status from public.bookings
  where id = (select booking_id from public.stays where id = '00000000-0000-0000-0000-0000000000b1')) = 'confirmed');
select tests.ok('admin: and holds it for about 3 days', (select hold_until between now() + interval '71 hours' and now() + interval '73 hours'
  from public.stays where id = '00000000-0000-0000-0000-0000000000b1'));
select tests.ok('admin: a second stay cannot take the same nights', tests.err($q$select public.stay_confirm('00000000-0000-0000-0000-0000000000b3', 300, 150)$q$) = '23P01');
select tests.ok('admin: a stay with no profile yet cannot be confirmed', tests.err($q$select public.stay_confirm('00000000-0000-0000-0000-0000000000b2', 300, 150)$q$) = '22023');
select tests.ok('admin: a deposit above the total is refused', tests.err($q$select public.stay_confirm('00000000-0000-0000-0000-0000000000b1', 100, 500)$q$) = '22023');
-- Cal (on Mia's stay) has a confirmed account and is a joining member; Mia is a member already; make Cal joining
reset role;
update public.user_profiles set role = 'joining' where id = '00000000-0000-0000-0000-00000000000e';
update auth.users set email_confirmed_at = now() where id in ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000e');
-- A placeholder on the same stay: no confirmed email, so it stays a guest
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000012', 'p@example.test');
insert into public.stay_people (stay_id, profile_id, first_name, email) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000012', 'Pia', 'p@example.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.ok('admin: checking the deposit makes it Deposit paid', (select stage from public.stay_payment_check('00000000-0000-0000-0000-0000000000d1')) = 'deposit_paid');
select tests.ok('members: a joining member with an account on the stay becomes a member', (select role from public.user_profiles where id = '00000000-0000-0000-0000-00000000000e') = 'member');
select tests.ok('members: a placeholder (no account) stays a guest', (select role from public.user_profiles where id = '00000000-0000-0000-0000-000000000012') = 'explorer');
select tests.ok('members: an admin is never moved', (select role from public.user_profiles where id = '00000000-0000-0000-0000-00000000000a') = 'admin');
select tests.ok('admin: the check is signed', (select checked_by from public.stay_payments where id = '00000000-0000-0000-0000-0000000000d1') = '00000000-0000-0000-0000-00000000000a');
insert into public.stay_payments (id, stay_id, kind, amount, claimed_at) values ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', 'balance', 500, now());
select tests.ok('admin: checking the rest makes it Fully paid', (select stage from public.stay_payment_check('00000000-0000-0000-0000-0000000000d2')) = 'fully_paid');
select tests.ok('admin: declines with a reason', (select closed_as from public.stay_decline('00000000-0000-0000-0000-0000000000b2', 'Not a fit')) = 'declined');
select tests.ok('admin: a declined request is forgotten after 6 months', (select purge_after = (now() + interval '6 months')::date
  from public.stays where id = '00000000-0000-0000-0000-0000000000b2'));
select tests.ok('admin: moves a stay to Left', tests.rows($q$update public.stays set stage = 'left' where id = '00000000-0000-0000-0000-0000000000b1'$q$) = 1);
select tests.ok('admin: phone kept 12 months after the stay ends', (select purge_after from public.stay_contacts where person_id = '00000000-0000-0000-0000-0000000000c1') = date '2028-03-20');
select tests.ok('admin: emergency contact too', (select purge_after from public.stay_emergency where person_id = '00000000-0000-0000-0000-0000000000c1') = date '2028-03-20');
select tests.ok('admin: a stay that left is not forgotten itself', (select purge_after is null from public.stays where id = '00000000-0000-0000-0000-0000000000b1'));
select tests.ok('admin: every stage change is in the log', (select count(*) from public.stay_events where kind = 'stage' and stay_id = '00000000-0000-0000-0000-0000000000b1') >= 6);
select tests.ok('admin: reads emergency contacts', (select count(*) from public.stay_emergency) = 1);
select tests.ok('admin: changes the settings', tests.rows($q$update public.stay_settings set ref_prefix = 'TEST'$q$) = 1);
select tests.ok('admin: no private-link hashes either (the server only)', tests.err('select * from public.stay_links') = '42501');
select tests.ok('admin: sets money with no stay aside', tests.rows($q$update public.stay_incoming_payments set set_aside_at = now()$q$) = 1);
select tests.ok('admin: setting aside is signed', (select set_aside_by from public.stay_incoming_payments) = '00000000-0000-0000-0000-00000000000a');
select tests.ok('admin: cannot change what Wise reported', tests.err($q$update public.stay_incoming_payments set amount = 1$q$) = '42501');
select tests.ok('admin: cannot match it from the browser', tests.err($q$update public.stay_incoming_payments set stay_id = '00000000-0000-0000-0000-0000000000b1'$q$) = '42501');
select tests.ok('admin: adds a stay by hand', tests.err($q$insert into public.stays (entered_via, check_in, check_out) values ('hand', '2027-05-01', '2027-05-09')$q$) = 'ok');

-- ── The server (service role): what guests do through their private link ─────
reset role;
set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select tests.ok('server: adds a request from the booking link', tests.err($q$insert into public.stays (check_in, check_out, source_channel) values ('2027-06-01', '2027-06-05', 'website')$q$) = 'ok');
select tests.ok('server: finds a profile by email', (select count(*) from public.stays_profile_by_email('M@Example.test ')) = 1);
select tests.ok('server: says whether it is a placeholder', (select placeholder from public.stays_profile_by_email('m@example.test')) = false);
select tests.ok('server: finds a person by the hash of their link', (select count(*) from public.stay_links where hash = repeat('a', 64)) = 1);
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000012';
update public.stays set stage = 'on_site' where id = '00000000-0000-0000-0000-0000000000b1';
set local role service_role;
select tests.ok('server: a guest who makes their account after the deposit becomes a member', public.stays_promote('00000000-0000-0000-0000-000000000012') = 'member');
reset role;
update public.stays set stage = 'left' where id = '00000000-0000-0000-0000-0000000000b1';
set local role service_role;
select tests.ok('server: matches a Wise email to a stay', tests.rows($q$update public.stay_incoming_payments set stay_id = '00000000-0000-0000-0000-0000000000b3', set_aside_at = null where message_id = 'gmail-1'$q$) = 1);
select tests.ok('server: the same email is kept once', tests.err($q$insert into public.stay_incoming_payments (message_id) values ('gmail-1')$q$) = '23505');
select tests.ok('server: records "I paid"', tests.err($q$insert into public.stay_payments (stay_id, amount, claimed_at) values ('00000000-0000-0000-0000-0000000000b3', 150, now())$q$) = 'ok');
select tests.ok('server: a payment from the Wise email reader has its own source', tests.err($q$insert into public.stay_payments (stay_id, amount, source, wise_seen) values ('00000000-0000-0000-0000-0000000000b3', 150, 'wise-email', '{"reference":"TEST-1234"}')$q$) = 'ok');
reset role;

-- ── Forgetting what is due ────────────────────────────────────────────────────
-- The dates are worked out by the triggers, so move time instead: Mia's stay ended 13 months ago, Zed was declined 7
update public.stay_contacts set purge_after = current_date - 1;
select tests.ok('forget: a purge date set by hand is worked out again', (select purge_after from public.stay_contacts) = date '2028-03-20');
update public.stays set check_in = (current_date - interval '14 months')::date, check_out = (current_date - interval '13 months')::date
 where id = '00000000-0000-0000-0000-0000000000b1';
update public.stays set closed_at = now() - interval '7 months' where id = '00000000-0000-0000-0000-0000000000b2';
select tests.ok('forget: nothing of a recent stay goes', (select purge_after > current_date from public.stays where id = '00000000-0000-0000-0000-0000000000b3') is not true
  and (select count(*) from public.stay_people where stay_id = '00000000-0000-0000-0000-0000000000b3') = 1);
select tests.ok('forget: deletes due phones, emergency contacts and declined requests', (select private.stays_forget() = '{"stays": 1, "contacts": 1, "emergency": 1, "incoming": 0}'::jsonb));
select tests.ok('forget: the stay that left is still there', (select count(*) from public.stays where id = '00000000-0000-0000-0000-0000000000b1') = 1);
select tests.ok('forget: the people of a forgotten request go with it', (select count(*) from public.stay_people where stay_id = '00000000-0000-0000-0000-0000000000b2') = 0);

-- ── Results ───────────────────────────────────────────────────────────────────
select (case when pass then 'pass  ' else 'FAIL  ' end) || label as result from tests.results order by n;
select count(*) filter (where pass) as passed, count(*) filter (where not pass) as failed from tests.results;
rollback;
