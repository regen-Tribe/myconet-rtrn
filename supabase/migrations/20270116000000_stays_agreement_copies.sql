-- A saved copy of the agreements Finish booking reads from the second brain (Protopia, 28 Nov 2026).
--
-- Finish booking reads the Community Agreements and the stay agreement live from the second brain on GitHub
-- (m20-stays/lib/agreements.ts). When that read failed (the portal's GitHub token lost access), the stay agreement step
-- was skipped without a word and the guest agreed to "draft". Now:
--   · every read that works saves the note's text here, when it changed since the last one (one row per note path);
--   · a read that fails uses this copy instead: the same text, the same version, the same steps for the guest;
--   · the team gets one email a day per note while it's failing (alerted_at), with GitHub's status (last_error).
--
-- Only the server reads and writes it (the service role, which skips RLS): RLS is on with no policy, and the table is
-- closed to anon and authenticated. The text is the note as it is in the second brain (visibility: members), never a
-- guest's data. Safe to run again.

create table if not exists public.stay_agreement_copies (
  path          text primary key,              -- the note's path in knowledge.repo (stays.agreements.note / .stayNote)
  raw           text,                          -- the note as read, front matter included; null until a read works
  version       text,                          -- its front matter's version, when it was saved
  read_at       timestamptz,                   -- when this text was read (saved only when it changed)
  failing_since timestamptz,                   -- the first failed read since the last one that worked; null = reading fine
  last_error    text,                          -- why the last read failed ("GitHub 404", "timeout", …), never a token
  alerted_at    timestamptz,                   -- the last email to the team about it (at most one a day per note)
  updated_at    timestamptz not null default now()
);

comment on table public.stay_agreement_copies is
  'The last good copy of each agreements note Finish booking reads from the second brain, used when GitHub can''t be read. Server only.';

alter table public.stay_agreement_copies enable row level security;
revoke all on table public.stay_agreement_copies from public, anon, authenticated;
grant all on table public.stay_agreement_copies to service_role;
