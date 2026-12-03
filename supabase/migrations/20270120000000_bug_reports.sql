-- Report a bug (core): anyone signed in sends a bug or a feature request from the menu under their name in the top
-- bar, with a screenshot of the page taken the moment they clicked. Admins see them in Admin › Reports and mark them
-- done. The screenshot can show members' personal data, so it stays in a private bucket the admins read by signed
-- link; only the server (/api/reports, service role) uploads. Safe to run again.

create table if not exists public.bug_reports (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  user_id         uuid default auth.uid() references auth.users (id) on delete set null,
  kind            text not null default 'bug' check (kind in ('bug', 'feature')),
  message         text not null check (length(message) between 1 and 4000),
  -- The page they were on (path and query) and their browser, so the team can see it the same way
  page            text check (length(page) <= 500),
  browser         text check (length(browser) <= 500),
  screenshot_path text check (length(screenshot_path) <= 300),
  status          text not null default 'new' check (status in ('new', 'done'))
);
comment on table public.bug_reports is 'Bugs and feature requests sent from the top bar menu (Report a bug); Admin › Reports';

create index if not exists bug_reports_created_idx on public.bug_reports (created_at desc);

alter table public.bug_reports enable row level security;

-- Each person sends their own; admins read them all and mark them done
drop policy if exists "bug reports: send your own" on public.bug_reports;
create policy "bug reports: send your own" on public.bug_reports for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "bug reports: admins read" on public.bug_reports;
create policy "bug reports: admins read" on public.bug_reports for select to authenticated
  using ((select private.my_role()) = 'admin');
drop policy if exists "bug reports: admins update" on public.bug_reports;
create policy "bug reports: admins update" on public.bug_reports for update to authenticated
  using ((select private.my_role()) = 'admin')
  with check ((select private.my_role()) = 'admin');

drop trigger if exists bug_reports_touch_updated_at on public.bug_reports;
create trigger bug_reports_touch_updated_at before update on public.bug_reports
  for each row execute function public.touch_events_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bug-reports', 'bug-reports', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Admins read the screenshots; no insert, update or delete policy: only the server writes here
drop policy if exists "bug report screenshots: admins read" on storage.objects;
create policy "bug report screenshots: admins read" on storage.objects for select to authenticated
  using (bucket_id = 'bug-reports' and (select private.my_role()) = 'admin');
