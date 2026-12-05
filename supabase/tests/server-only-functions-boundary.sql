-- Functions only the server calls (20270122000000_server_only_functions.sql), proven on a local Postgres with made-up
-- people. Run it with supabase/tests/run.sh server-only-functions-boundary.sql. One transaction, rolled back.

\set ON_ERROR_STOP 1
begin;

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

-- a admin · m member
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test', '{"first_name":"Ada"}'),
  ('00000000-0000-0000-0000-00000000000d', 'm@example.test', '{"first_name":"Mia"}');
update public.user_profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
update public.user_profiles set role = 'member' where id = '00000000-0000-0000-0000-00000000000d';

create table tests.calls (label text, q text);
insert into tests.calls values
  ('count a question',   $q$select public.assistant_count_question('user:someone-else', 24)$q$),
  ('log a question',     $q$select public.assistant_log_question('Forged?', 'Forged.', true, null)$q$),
  ('log a sign-in email',$q$select public.auth_email_log_add('x', 'reset', 'm@example.test', true, null)$q$),
  ('claim the feeds',    $q$select * from public.calendar_feeds_claim(null, '1 hour', null)$q$),
  ('apply a feed',       $q$select public.calendar_feed_apply(null, gen_random_uuid(), '[]'::jsonb, now(), now(), null)$q$),
  ('read the feeds',     $q$select * from public.calendar_push_feeds(null)$q$),
  ('mark a pushed event',$q$select public.calendar_push_mark(null, gen_random_uuid(), '', '')$q$),
  ('run a trigger function by hand (leads)',   $q$select public.circle_leads_are_members()$q$),
  ('run a trigger function by hand (circles)', $q$select public.circles_request_brain_update()$q$),
  ('run a trigger function by hand (members)', $q$select public.org_members_request_brain_update()$q$);
grant select on tests.calls to anon, authenticated, service_role;

set local role anon;
select tests.ok('visitor: can''t ' || label, tests.err(q) = '42501') from tests.calls;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
select tests.ok('member: can''t ' || label, tests.err(q) = '42501') from tests.calls;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.ok('admin, from the browser: can''t ' || label, tests.err(q) = '42501') from tests.calls;

-- The server: no secret needed for the calendar, and the log names the person
set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select tests.ok('server: counts a question', tests.err($q$select public.assistant_count_question('user:test', 24)$q$) = 'ok');
select tests.ok('server: logs a question for a person',
  tests.err($q$select public.assistant_log_question('What is here?', 'A garden.', true, '00000000-0000-0000-0000-00000000000d')$q$) = 'ok');
select tests.ok('server: claims the feeds without a secret', tests.err($q$select * from public.calendar_feeds_claim(null, '1 hour', null)$q$) = 'ok');
select tests.ok('server: reads the feeds without a secret', tests.err($q$select * from public.calendar_push_feeds(null)$q$) = 'ok');
select tests.ok('server: marks a pushed event', tests.err($q$select public.calendar_push_mark(null, gen_random_uuid(), '', '')$q$) = 'ok');

reset role;
select tests.ok('the logged question carries the person',
  exists (select 1 from public.assistant_questions where question = 'What is here?' and user_id = '00000000-0000-0000-0000-00000000000d'));
-- Triggers still fire for people: a member's own profile update runs circle_leads_are_members
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.ok('triggers still fire: an admin makes a member a circle lead',
  tests.err($q$update public.user_profiles set role = 'circle_lead' where id = '00000000-0000-0000-0000-00000000000d'$q$) = 'ok');
reset role;

select case when pass then 'ok   ' else 'FAIL ' end || label from tests.results order by n;
select case when bool_and(pass) then 'ALL PASS (' || count(*) || ')' else 'FAILED: ' || count(*) filter (where not pass) end from tests.results;
rollback;
