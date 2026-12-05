-- Functions only the portal's own server calls are closed to everyone else.
--
-- They were granted to anon and authenticated, because the server used to call them with the visitor's session. The
-- server now calls them with its service client (web/src/core/lib/supabase/service.ts), so a browser has no reason to
-- reach them. The secret checks inside stay as a second lock. Safe to run again.

-- 1. The calendar check also lets the server through when a community has no CALENDAR_SYNC_SECRET set
--    ("Sync now" used to work there through the admin's own session; the route still checks for an admin first)
create or replace function private.can_sync_calendars(p_secret text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $$
  -- coalesce: for visitors my_role() is null, and null must mean "no"
  select coalesce((select private.my_role()) = 'admin', false)
    or coalesce((select auth.role()) = 'service_role', false)
    or (p_secret is not null and exists (
      select 1 from private.calendar_sync_key k
      where k.hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')));
$$;

-- 2. The assistant's log names the person itself: with the service client auth.uid() is empty
drop function if exists public.assistant_log_question(text, text, boolean);
create or replace function public.assistant_log_question(p_question text, p_answer text, p_answered boolean, p_user_id uuid default null)
 returns void
 language sql
 security definer
 set search_path to ''
as $$
  insert into public.assistant_questions (user_id, question, answer, answered)
  values (p_user_id, left(p_question, 2000), left(p_answer, 8000), coalesce(p_answered, true));
$$;

-- 3. Server only: the assistant's counter and log, the sign-in email log, the calendar sync and push
do $$
declare f text;
begin
  foreach f in array array[
    'public.assistant_count_question(text, integer)',
    'public.assistant_log_question(text, text, boolean, uuid)',
    'public.auth_email_log_add(text, text, text, boolean, text)',
    'public.calendar_feeds_claim(text, interval, uuid)',
    'public.calendar_feed_apply(text, uuid, jsonb, timestamptz, timestamptz, text)',
    'public.calendar_push_feeds(text)',
    'public.calendar_push_mark(text, uuid, text, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;

  -- 4. Trigger functions run from their triggers whoever may call them; nobody calls them by hand
  foreach f in array array[
    'public.circle_leads_are_members()',
    'public.circles_request_brain_update()',
    'public.org_members_request_brain_update()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
