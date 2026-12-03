-- The agreements' saved copy (20270116000000_stays_agreement_copies.sql), proven on a local Postgres: only the server
-- (service role) reads and writes it; a visitor or a signed-in member can't, and the day's email is claimed once.
-- Run it with supabase/tests/run.sh agreement-copies-boundary.sql. One transaction, rolled back. Prints names and counts.

\set ON_ERROR_STOP 1
begin;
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

insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'admin@example.test', '{"first_name":"Ada"}', '{}');

-- ── The server saves a copy and claims the day's email once ──────────────────
set local role service_role;
select tests.ok('server: saves a copy', tests.err($q$insert into public.stay_agreement_copies (path, raw, version, read_at) values ('notes/a.md', '---\nversion: 0.5\n---\n# A', '0.5', now())$q$) = 'ok');
select tests.ok('server: reads it', (select count(*) from public.stay_agreement_copies where path = 'notes/a.md') = 1);
select tests.ok('server: records a failure without a copy (raw stays null)', tests.err($q$insert into public.stay_agreement_copies (path, failing_since, last_error) values ('notes/b.md', now(), 'GitHub said 404')$q$) = 'ok');
with c as (update public.stay_agreement_copies set alerted_at = now() where path = 'notes/a.md' and (alerted_at is null or alerted_at < now() - interval '1 day') returning 1)
select tests.ok('server: claims the day''s email', (select count(*) from c) = 1);
with c as (update public.stay_agreement_copies set alerted_at = now() where path = 'notes/a.md' and (alerted_at is null or alerted_at < now() - interval '1 day') returning 1)
select tests.ok('server: a second claim the same day gets nothing', (select count(*) from c) = 0);
reset role;

-- ── Nobody else, signed in or not ────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select tests.ok('signed in: can''t read it', tests.err($q$select 1 from public.stay_agreement_copies$q$) = '42501');
select tests.ok('signed in: can''t write it', tests.err($q$insert into public.stay_agreement_copies (path, raw) values ('notes/c.md', 'x')$q$) = '42501');
select tests.ok('signed in: can''t change it', tests.err($q$update public.stay_agreement_copies set raw = 'x'$q$) = '42501');
reset role;
set local role anon;
select tests.ok('visitor: can''t read it', tests.err($q$select 1 from public.stay_agreement_copies$q$) = '42501');
select tests.ok('visitor: can''t write it', tests.err($q$insert into public.stay_agreement_copies (path, raw) values ('notes/d.md', 'x')$q$) = '42501');
reset role;

-- ── Results ───────────────────────────────────────────────────────────────────
select (case when pass then 'pass  ' else 'FAIL  ' end) || label as result from tests.results order by n;
select count(*) filter (where pass) as passed, count(*) filter (where not pass) as failed from tests.results;
rollback;
