-- Tags on tasks (Protopia's Operations board review, 28 Nov: "add tag option for all tasks - 'shopping list',
-- 'research'"). A few short words a task can carry beside its circle, to group and filter work across circles.
-- Both kinds of task: a bigger task (projects) and a task of its own or a subtask (deliverables).
--
-- Who may change them is who may change the task: the existing row policies, nothing new. Safe to re-run.

alter table public.deliverables
  add column if not exists tags text[] not null default '{}';
alter table public.projects
  add column if not exists tags text[] not null default '{}';

-- At most 10 tags of 1 to 30 characters each, no blank ones
create or replace function private.tags_ok(t text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(cardinality(t), 0) <= 10
     and not exists (select 1 from unnest(coalesce(t, '{}'::text[])) x where char_length(btrim(x)) not between 1 and 30)
$$;

alter table public.deliverables drop constraint if exists deliverables_tags_ok;
alter table public.deliverables add constraint deliverables_tags_ok check (private.tags_ok(tags));
alter table public.projects drop constraint if exists projects_tags_ok;
alter table public.projects add constraint projects_tags_ok check (private.tags_ok(tags));

-- Filtering by a tag on the board
create index if not exists deliverables_tags_idx on public.deliverables using gin (tags);
create index if not exists projects_tags_idx on public.projects using gin (tags);
