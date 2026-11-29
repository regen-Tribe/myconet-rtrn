-- Stays: the record behind every stay (modules/m20-stays). A stay exists on its own, next to room bookings,
-- and can exist before it has a room (the waiting list). Used only where a community turns on
-- "stays": { "requests": true } in instance/config.jsonc; the tables are harmless and empty everywhere else.
--
-- Who reads and writes what:
--   - a person reads their own stays (as the booker or one of the people on it) and the people on them;
--     never the staff tables below. Guests with no account never touch tables: server routes check the
--     private link's token and use the service role.
--   - admins read and do everything.
--   - the hospitality lead (a lead of a circle with the 'hosting' duty: step 2's private.hosts_guests()) reads every stay, its
--     contacts, payments and log; writes notes and the next step; and moves a stay between New, Talking
--     and Call booked. Only admins confirm, decline, set the total or mark a payment checked.
--   - the emergency contact: only admins and stay_settings.general_managers.
--
-- Retention: purge_after on stays, stay_contacts and stay_emergency is kept up to date by a trigger
-- (phone, arrival and emergency contact 12 months after the stay ends or is cancelled; a declined request
-- 6 months after it was declined). private.stays_forget() deletes what is due. Nothing runs it yet.

-- ── Settings (one row) ────────────────────────────────────────────────────────

create table if not exists public.stay_settings (
  id                  boolean primary key default true check (id),
  -- The people who may read emergency contacts, besides admins
  general_managers    uuid[] not null default '{}',
  -- The start of each stay's payment reference: STAY-4821
  ref_prefix          text not null default 'STAY' check (ref_prefix ~ '^[A-Z][A-Z0-9]{1,9}$'),
  updated_at          timestamptz not null default now()
);
insert into public.stay_settings (id) values (true) on conflict do nothing;
alter table public.stay_settings enable row level security;

-- ── Who is who (security definer, outside the API) ────────────────────────────

create or replace function private.stays_admin()
 returns boolean language sql stable security definer set search_path to ''
as $$ select coalesce((select private.my_role()) = 'admin', false) $$;

-- Admins and the hospitality lead: a lead of a circle with the 'hosting' duty (step 2, circles.duties). One definition
-- for the whole portal: the same people read guests' diet and allergies (20270103000000_profile_questions.sql)
create or replace function private.stays_host()
 returns boolean language sql stable security definer set search_path to ''
as $$ select coalesce((select private.hosts_guests()), false) $$;

create or replace function private.stays_gm()
 returns boolean language sql stable security definer set search_path to ''
as $$
  select coalesce((select private.my_role()) = 'admin', false)
      or exists (select 1 from public.stay_settings s where (select auth.uid()) = any (s.general_managers))
$$;

grant execute on function private.stays_admin(), private.stays_host(), private.stays_gm() to authenticated;

drop policy if exists "stay settings: admins and hosts read" on public.stay_settings;
create policy "stay settings: admins and hosts read" on public.stay_settings
  for select to authenticated using ((select private.stays_host()));
drop policy if exists "stay settings: admins edit" on public.stay_settings;
create policy "stay settings: admins edit" on public.stay_settings
  for update to authenticated using ((select private.stays_admin())) with check ((select private.stays_admin()));

-- ── The stay ──────────────────────────────────────────────────────────────────

create table if not exists public.stays (
  id               uuid primary key default gen_random_uuid(),
  -- Unique per stay, for matching payments: STAY-4821
  ref              text not null unique,
  -- The booker's profile: a placeholder until claimed. Null until the private link is opened (or an admin
  -- adds the stay), so a typed email never joins someone else's profile
  booker_id        uuid references public.user_profiles(id) on delete set null,
  -- Who entered it: null from the public booking link, the person from Plan a stay, an admin by hand
  created_by       uuid references public.user_profiles(id) on delete set null,
  -- 'link' (public booking link), 'portal' (Plan a stay), 'hand' (an admin, e.g. the old website form)
  entered_via      text not null default 'link' check (entered_via in ('link', 'portal', 'hand')),

  check_in         date,
  check_out        date,
  -- The room wanted; the room booking once confirmed
  item_id          uuid references public.booking_items(id) on delete set null,
  booking_id       uuid references public.bookings(id) on delete set null,
  nothing_free     boolean not null default false,
  wish             text check (length(wish) <= 500),

  hours_per_week   smallint check (hours_per_week between 0 and 80),
  skills           text[] not null default '{}',
  -- Everything else they typed, as they typed it (the private page shows only this): about, what brings
  -- them, daily work, experience, how they heard, "show my profile". Copied to the profile where it has a field
  answers          jsonb not null default '{}' check (jsonb_typeof(answers) = 'object'),

  -- Where it came from, read from the link, never asked: a channel (website, instagram, whatsapp…),
  -- the member who shared it, and the raw ?via= value
  source_channel   text check (length(source_channel) <= 40),
  source_by        uuid references public.user_profiles(id) on delete set null,
  source_note      text check (length(source_note) <= 200),

  stage            text not null default 'new' check (stage in (
                     'new', 'talking', 'call_booked', 'confirmed', 'deposit_paid', 'fully_paid',
                     'arriving', 'on_site', 'left', 'not_coming', 'waiting_list')),
  stage_changed_at timestamptz not null default now(),
  -- With not_coming: declined by an admin, or cancelled (by the guest or for them)
  closed_as        text check (closed_as in ('declined', 'cancelled')),
  closed_at        timestamptz,

  -- The deal an admin set with the yes
  total_amount     numeric(10,2) check (total_amount >= 0),
  deposit_amount   numeric(10,2) check (deposit_amount >= 0),
  currency         text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  deal_note        text check (length(deal_note) <= 500),
  -- The Wise payment links an admin made for this stay (named with the stay's reference): the deposit or the whole
  -- stay, and the balance. Empty = the guest sees the account details from the config
  pay_link         text check (pay_link ~ '^https://' and length(pay_link) <= 500),
  balance_link     text check (balance_link ~ '^https://' and length(balance_link) <= 500),
  hold_until       timestamptz,
  decided_by       uuid references public.user_profiles(id) on delete set null,
  decided_at       timestamptz,

  agreements_version text check (length(agreements_version) <= 40),
  agreed_at        timestamptz,

  purge_after      date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (check_in is null or check_out is null or check_in < check_out),
  check (deposit_amount is null or total_amount is null or deposit_amount <= total_amount)
);
create index if not exists stays_stage_idx on public.stays (stage);
create index if not exists stays_dates_idx on public.stays (check_in, check_out);
create index if not exists stays_booker_idx on public.stays (booker_id);

-- Everyone coming, the booker first. Children have an age and usually no email or profile.
create table if not exists public.stay_people (
  id             uuid primary key default gen_random_uuid(),
  stay_id        uuid not null references public.stays(id) on delete cascade,
  profile_id     uuid references public.user_profiles(id) on delete set null,
  is_booker      boolean not null default false,
  first_name     text not null check (length(trim(first_name)) between 1 and 80),
  last_name      text check (length(last_name) <= 80),
  email          text check (email is null or (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')),
  is_child       boolean not null default false,
  age            smallint check (age between 0 and 17),
  -- The private link (stay_links holds the hashes): when one was first sent, and first opened (that confirms the email)
  link_sent_at   timestamptz,
  link_opened_at timestamptz,
  sort_order     smallint not null default 0,
  created_at     timestamptz not null default now(),
  check (not is_child or age is not null)
);
create unique index if not exists stay_people_one_booker on public.stay_people (stay_id) where is_booker;
create index if not exists stay_people_stay_idx on public.stay_people (stay_id);
create index if not exists stay_people_profile_idx on public.stay_people (profile_id);
create index if not exists stay_people_email_idx on public.stay_people (email);

-- Private links: /stay/<token>. Only the token's SHA-256 is kept, so a copy of the database opens nobody's stay.
-- A person can have several (each email carries one; a lost link gets a new one). Server only: no policies.
create table if not exists public.stay_links (
  hash         text primary key check (hash ~ '^[0-9a-f]{64}$'),
  person_id    uuid not null references public.stay_people(id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists stay_links_person_idx on public.stay_links (person_id);

-- The public booking link's limits: one row per request or lost-link email, hashed, kept 30 days. Server only
create table if not exists public.stay_request_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  kind        text not null check (kind in ('request', 'lost_link')),
  ip_hash     text check (ip_hash ~ '^[0-9a-f]{64}$'),
  email_hash  text check (email_hash ~ '^[0-9a-f]{64}$')
);
create index if not exists stay_request_log_at_idx on public.stay_request_log (at);

-- Phone (with country code, for WhatsApp) and arrival details, per person: admins and the hospitality lead
create table if not exists public.stay_contacts (
  person_id    uuid primary key references public.stay_people(id) on delete cascade,
  phone        text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- { "time": "14:00", "pickup": "yes" | "no" | "not_sure", "transport": "…" }
  arrival      jsonb not null default '{}' check (jsonb_typeof(arrival) = 'object'),
  -- { "photos": true, "video": true, "voice": false }
  media        jsonb not null default '{}' check (jsonb_typeof(media) = 'object'),
  purge_after  date,
  updated_at   timestamptz not null default now()
);

-- The emergency contact: admins and the general manager only
create table if not exists public.stay_emergency (
  person_id    uuid primary key references public.stay_people(id) on delete cascade,
  name         text check (length(name) <= 120),
  phone        text check (length(phone) <= 40),
  relation     text check (length(relation) <= 60),
  purge_after  date,
  updated_at   timestamptz not null default now()
);

-- The next step, for the team only
create table if not exists public.stay_staff (
  stay_id       uuid primary key references public.stays(id) on delete cascade,
  next_step     text check (length(next_step) <= 300),
  next_step_on  date,
  updated_by    uuid references public.user_profiles(id) on delete set null,
  updated_at    timestamptz not null default now()
);

-- Payments: "I paid" (and an optional screenshot), what Wise reported, who checked
create table if not exists public.stay_payments (
  id              uuid primary key default gen_random_uuid(),
  stay_id         uuid not null references public.stays(id) on delete cascade,
  kind            text not null default 'deposit' check (kind in ('deposit', 'balance', 'full')),
  -- Where it came from: the guest's "I paid", an admin recording money received, or (later) the Wise email reader
  source          text not null default 'guest' check (source in ('guest', 'manual', 'wise-email')),
  amount          numeric(10,2) check (amount >= 0),
  currency        text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  claimed_at      timestamptz,
  -- In the private stay-payments bucket
  screenshot_path text check (length(screenshot_path) <= 300),
  -- { "amount": 500, "currency": "USD", "sender": "…", "reference": "STAY-4821", "received_at": "…" }
  wise_seen       jsonb check (wise_seen is null or jsonb_typeof(wise_seen) = 'object'),
  wise_seen_at    timestamptz,
  checked_by      uuid references public.user_profiles(id) on delete set null,
  checked_at      timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists stay_payments_stay_idx on public.stay_payments (stay_id);

-- A log of every touch: emails sent, link opened, stage changes, notes, WhatsApp, calls, payments
create table if not exists public.stay_events (
  id       bigint generated always as identity primary key,
  stay_id  uuid not null references public.stays(id) on delete cascade,
  at       timestamptz not null default now(),
  by       uuid references public.user_profiles(id) on delete set null,
  kind     text not null check (kind in (
             'created', 'stage', 'note', 'whatsapp', 'call', 'next_step', 'email', 'email_not_sent',
             'link_sent', 'link_opened', 'changed', 'confirmed', 'declined', 'cancelled', 'deal',
             'agreed', 'paid', 'wise', 'checked', 'matched', 'warning')),
  body     text check (length(body) <= 2000),
  data     jsonb not null default '{}' check (jsonb_typeof(data) = 'object')
);
create index if not exists stay_events_stay_idx on public.stay_events (stay_id, at desc);

-- ── Is this my stay? ──────────────────────────────────────────────────────────

create or replace function private.my_stay(p_stay uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.stays s where s.id = p_stay and s.booker_id = (select auth.uid())
    union all
    select 1 from public.stay_people p where p.stay_id = p_stay and p.profile_id = (select auth.uid())
  )
$$;
grant execute on function private.my_stay(uuid) to authenticated;

-- ── References: STAY-4821, unique, made by the database ──────────────────────

create or replace function private.new_stay_ref()
 returns text language plpgsql volatile security definer set search_path to ''
as $$
declare
  v_prefix text := coalesce((select ref_prefix from public.stay_settings where id), 'STAY');
  v_ref text;
  v_digits int := 4;
begin
  for i in 1..60 loop
    -- After 20 clashes, one more digit (10,000 stays use most four-digit numbers)
    if i % 20 = 0 then v_digits := v_digits + 1; end if;
    v_ref := v_prefix || '-' || lpad((floor(random() * (10 ^ v_digits)))::bigint::text, v_digits, '0');
    if v_ref !~ ('-0') and not exists (select 1 from public.stays where ref = v_ref) then
      return v_ref;
    end if;
  end loop;
  raise exception 'Could not find a free stay reference';
end $$;
revoke all on function private.new_stay_ref() from public, anon, authenticated;

-- ── Guards: who may change what ───────────────────────────────────────────────

-- The service role and migrations pass; admins pass; a hospitality lead may only move the stage between
-- New, Talking and Call booked. Retention dates and timestamps are kept here for everyone.
create or replace function private.stays_guard()
 returns trigger language plpgsql set search_path to ''
as $$
declare
  v_row public.stays;
  v_early constant text[] := array['new', 'talking', 'call_booked'];
begin
  if tg_op = 'INSERT' then
    if new.ref is null or new.ref = '' then new.ref := private.new_stay_ref(); end if;
    new.stage_changed_at := now();
  else
    new.updated_at := now();
    if new.stage is distinct from old.stage then new.stage_changed_at := now(); end if;
  end if;

  if current_user in ('authenticated', 'anon') and not (select private.stays_admin()) then
    if tg_op = 'INSERT' then
      raise exception 'Only an admin can add a stay here' using errcode = '42501';
    end if;
    -- Everything but the stage must stay as it was
    v_row := new;
    v_row.stage := old.stage;
    v_row.stage_changed_at := old.stage_changed_at;
    v_row.updated_at := old.updated_at;
    if v_row is distinct from old then
      raise exception 'Only an admin can change this stay' using errcode = '42501';
    end if;
    if new.stage is distinct from old.stage
       and not (old.stage = any (v_early) and new.stage = any (v_early) and (select private.stays_host())) then
      raise exception 'Only an admin can move a stay to %', new.stage using errcode = '42501';
    end if;
  end if;

  -- Not coming says how; anything else clears it
  if new.stage = 'not_coming' then
    new.closed_as := coalesce(new.closed_as, 'cancelled');
    new.closed_at := coalesce(new.closed_at, now());
  else
    new.closed_as := null;
    new.closed_at := null;
  end if;
  -- A declined request is forgotten 6 months after; any other stay is kept (its contacts are not)
  new.purge_after := case when new.closed_as = 'declined' then (new.closed_at + interval '6 months')::date end;
  return new;
end $$;

drop trigger if exists stays_guard on public.stays;
create trigger stays_guard before insert or update on public.stays
  for each row execute function private.stays_guard();

-- Contacts and emergency contacts follow the stay: 12 months after it ends (or is cancelled)
create or replace function private.stays_contacts_purge_date(p_person uuid)
 returns date language sql stable security definer set search_path to ''
as $$
  select case
    when s.stage = 'left' then (coalesce(s.check_out, current_date) + interval '12 months')::date
    when s.stage = 'not_coming' and s.closed_as = 'declined' then (s.closed_at + interval '6 months')::date
    when s.stage = 'not_coming' then (coalesce(s.closed_at, now()) + interval '12 months')::date
  end
  from public.stay_people p join public.stays s on s.id = p.stay_id where p.id = p_person
$$;
revoke all on function private.stays_contacts_purge_date(uuid) from public, anon, authenticated;

create or replace function private.stay_contacts_stamp()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  new.updated_at := now();
  new.purge_after := private.stays_contacts_purge_date(new.person_id);
  return new;
end $$;
drop trigger if exists stay_contacts_stamp on public.stay_contacts;
create trigger stay_contacts_stamp before insert or update on public.stay_contacts
  for each row execute function private.stay_contacts_stamp();
drop trigger if exists stay_emergency_stamp on public.stay_emergency;
create trigger stay_emergency_stamp before insert or update on public.stay_emergency
  for each row execute function private.stay_contacts_stamp();

create or replace function private.stays_after_stage()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.stage is distinct from old.stage or new.closed_as is distinct from old.closed_as or new.check_out is distinct from old.check_out then
    update public.stay_contacts c set purge_after = private.stays_contacts_purge_date(c.person_id)
     where c.person_id in (select id from public.stay_people where stay_id = new.id);
    update public.stay_emergency e set purge_after = private.stays_contacts_purge_date(e.person_id)
     where e.person_id in (select id from public.stay_people where stay_id = new.id);
  end if;
  if new.stage is distinct from old.stage then
    insert into public.stay_events (stay_id, by, kind, data)
    values (new.id, (select auth.uid()), 'stage', jsonb_build_object('from', old.stage, 'to', new.stage));
  end if;
  return null;
end $$;
drop trigger if exists stays_after_stage on public.stays;
create trigger stays_after_stage after update on public.stays
  for each row execute function private.stays_after_stage();

-- The log is written once: whoever writes is the author, and only staff kinds come from the screen
create or replace function private.stay_events_guard()
 returns trigger language plpgsql set search_path to ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.by := (select auth.uid());
    new.at := now();
    if not (select private.stays_admin()) and new.kind not in ('note', 'whatsapp', 'call', 'next_step') then
      raise exception 'Only an admin can log that' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists stay_events_guard on public.stay_events;
create trigger stay_events_guard before insert on public.stay_events
  for each row execute function private.stay_events_guard();

create or replace function private.stay_staff_stamp()
 returns trigger language plpgsql set search_path to ''
as $$
begin
  new.updated_at := now();
  if current_user in ('authenticated', 'anon') then new.updated_by := (select auth.uid()); end if;
  return new;
end $$;
drop trigger if exists stay_staff_stamp on public.stay_staff;
create trigger stay_staff_stamp before insert or update on public.stay_staff
  for each row execute function private.stay_staff_stamp();

-- A payment is checked only by an admin; "I paid" and Wise's facts come through the server
create or replace function private.stay_payments_guard()
 returns trigger language plpgsql set search_path to ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not (select private.stays_admin()) then
    raise exception 'Only an admin can change a payment' using errcode = '42501';
  end if;
  if new.checked_at is not null and (tg_op = 'INSERT' or old.checked_at is null) and current_user in ('authenticated', 'anon') then
    new.checked_by := (select auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists stay_payments_guard on public.stay_payments;
create trigger stay_payments_guard before insert or update on public.stay_payments
  for each row execute function private.stay_payments_guard();

-- ── Row-level security ────────────────────────────────────────────────────────

alter table public.stays enable row level security;
alter table public.stay_people enable row level security;
alter table public.stay_contacts enable row level security;
alter table public.stay_emergency enable row level security;
alter table public.stay_staff enable row level security;
alter table public.stay_payments enable row level security;
alter table public.stay_events enable row level security;
alter table public.stay_links enable row level security;
alter table public.stay_request_log enable row level security;

-- Visitors never; signed-in people through the policies below
revoke all on public.stays, public.stay_people, public.stay_contacts, public.stay_emergency,
  public.stay_staff, public.stay_payments, public.stay_events, public.stay_settings from anon;
-- Links and the request log: the server only (no policy lets anyone else in either)
revoke all on public.stay_links, public.stay_request_log from anon, authenticated;

drop policy if exists "stays: own, or the team" on public.stays;
create policy "stays: own, or the team" on public.stays for select to authenticated
  using ((select private.stays_host()) or (select private.my_stay(id)));
drop policy if exists "stays: admins add" on public.stays;
create policy "stays: admins add" on public.stays for insert to authenticated
  with check ((select private.stays_admin()));
-- The guard says what a hospitality lead may change (the stage, between New, Talking and Call booked)
drop policy if exists "stays: the team changes" on public.stays;
create policy "stays: the team changes" on public.stays for update to authenticated
  using ((select private.stays_host())) with check ((select private.stays_host()));
drop policy if exists "stays: admins delete" on public.stays;
create policy "stays: admins delete" on public.stays for delete to authenticated
  using ((select private.stays_admin()));

drop policy if exists "stay people: own stay, or the team" on public.stay_people;
create policy "stay people: own stay, or the team" on public.stay_people for select to authenticated
  using ((select private.stays_host()) or (select private.my_stay(stay_id)));
drop policy if exists "stay people: admins write" on public.stay_people;
create policy "stay people: admins write" on public.stay_people for all to authenticated
  using ((select private.stays_admin())) with check ((select private.stays_admin()));

drop policy if exists "stay contacts: the team reads" on public.stay_contacts;
create policy "stay contacts: the team reads" on public.stay_contacts for select to authenticated
  using ((select private.stays_host()));
drop policy if exists "stay contacts: admins write" on public.stay_contacts;
create policy "stay contacts: admins write" on public.stay_contacts for all to authenticated
  using ((select private.stays_admin())) with check ((select private.stays_admin()));

drop policy if exists "stay emergency: admins and the general manager" on public.stay_emergency;
create policy "stay emergency: admins and the general manager" on public.stay_emergency for all to authenticated
  using ((select private.stays_gm())) with check ((select private.stays_gm()));

drop policy if exists "stay staff: the team" on public.stay_staff;
create policy "stay staff: the team" on public.stay_staff for all to authenticated
  using ((select private.stays_host())) with check ((select private.stays_host()));

drop policy if exists "stay payments: the team reads" on public.stay_payments;
create policy "stay payments: the team reads" on public.stay_payments for select to authenticated
  using ((select private.stays_host()));
drop policy if exists "stay payments: admins write" on public.stay_payments;
create policy "stay payments: admins write" on public.stay_payments for all to authenticated
  using ((select private.stays_admin())) with check ((select private.stays_admin()));

drop policy if exists "stay events: the team reads" on public.stay_events;
create policy "stay events: the team reads" on public.stay_events for select to authenticated
  using ((select private.stays_host()));
drop policy if exists "stay events: the team writes" on public.stay_events;
create policy "stay events: the team writes" on public.stay_events for insert to authenticated
  with check ((select private.stays_host()));
drop policy if exists "stay events: admins remove" on public.stay_events;
create policy "stay events: admins remove" on public.stay_events for delete to authenticated
  using ((select private.stays_admin()));
-- No update policy: the log is written once

grant select, insert, update, delete on public.stays, public.stay_people, public.stay_contacts,
  public.stay_emergency, public.stay_staff, public.stay_payments, public.stay_events to authenticated;
grant select, update on public.stay_settings to authenticated;

-- ── What only admins decide ───────────────────────────────────────────────────

-- Confirm: set the deal, book the room for the booker (it holds the nights) and hold it for Finish booking.
-- The room booking can't overlap another (bookings_no_overlap): a taken room fails here, never later.
create or replace function public.stay_confirm(
  p_stay uuid, p_total numeric, p_deposit numeric, p_hold_days int default 3, p_note text default null,
  p_pay_link text default null, p_balance_link text default null
) returns public.stays
 language plpgsql security definer set search_path to ''
as $$
declare
  v public.stays;
  v_booking uuid;
begin
  if not (select private.stays_admin()) then
    raise exception 'Only an admin can confirm a stay' using errcode = '42501';
  end if;
  select * into v from public.stays where id = p_stay for update;
  if v.id is null then raise exception 'No such stay' using errcode = 'P0002'; end if;
  if v.stage not in ('new', 'talking', 'call_booked', 'waiting_list', 'confirmed') then
    raise exception 'This stay is already %', v.stage using errcode = '22023';
  end if;
  if v.booker_id is null then raise exception 'The stay has no profile for its booker yet' using errcode = '22023'; end if;
  if v.item_id is null or v.check_in is null or v.check_out is null then
    raise exception 'Pick a room and dates before confirming' using errcode = '22023';
  end if;
  if p_total is null or p_total < 0 or p_deposit is null or p_deposit < 0 or p_deposit > p_total then
    raise exception 'Set the total and a deposit no larger than it' using errcode = '22023';
  end if;

  v_booking := v.booking_id;
  if v_booking is not null and not exists (
    select 1 from public.bookings b where b.id = v_booking and b.status in ('pending', 'confirmed')
      and b.item_id = v.item_id and b.starts_at = v.check_in::timestamp and b.ends_at = v.check_out::timestamp) then
    update public.bookings set status = 'cancelled' where id = v_booking and status in ('pending', 'confirmed');
    v_booking := null;
  end if;
  if v_booking is null then
    -- Local midnight to midnight, as the bookings form does ([) ranges: back-to-back stays don't clash)
    insert into public.bookings (item_id, user_id, starts_at, ends_at, note)
    values (v.item_id, v.booker_id, v.check_in::timestamp, v.check_out::timestamp, 'Stay ' || v.ref)
    returning id into v_booking;
    update public.bookings set status = 'confirmed' where id = v_booking and status <> 'confirmed';
  end if;

  update public.stays set
    booking_id = v_booking, total_amount = p_total, deposit_amount = p_deposit, deal_note = p_note,
    pay_link = nullif(trim(p_pay_link), ''), balance_link = nullif(trim(p_balance_link), ''),
    hold_until = now() + make_interval(days => greatest(coalesce(p_hold_days, 3), 1)),
    decided_by = (select auth.uid()), decided_at = now(), stage = 'confirmed'
  where id = p_stay returning * into v;
  insert into public.stay_events (stay_id, by, kind, data)
  values (p_stay, (select auth.uid()), 'confirmed',
          jsonb_build_object('total', p_total, 'deposit', p_deposit, 'hold_until', v.hold_until, 'booking_id', v_booking));
  return v;
end $$;

-- Decline: not coming, the room let go, the reason kept for the team
create or replace function public.stay_decline(p_stay uuid, p_reason text default null)
 returns public.stays language plpgsql security definer set search_path to ''
as $$
declare v public.stays;
begin
  if not (select private.stays_admin()) then
    raise exception 'Only an admin can decline a stay' using errcode = '42501';
  end if;
  update public.bookings set status = 'cancelled'
   where id = (select booking_id from public.stays where id = p_stay) and status in ('pending', 'confirmed');
  update public.stays set stage = 'not_coming', closed_as = 'declined', closed_at = now(),
    decided_by = (select auth.uid()), decided_at = now(), hold_until = null
   where id = p_stay returning * into v;
  if v.id is null then raise exception 'No such stay' using errcode = 'P0002'; end if;
  insert into public.stay_events (stay_id, by, kind, body) values (p_stay, (select auth.uid()), 'declined', left(p_reason, 2000));
  return v;
end $$;

-- Checked: an admin saw the money. Moves the stay to Deposit paid or Fully paid
create or replace function public.stay_payment_check(p_payment uuid, p_amount numeric default null)
 returns public.stays language plpgsql security definer set search_path to ''
as $$
declare
  v public.stays;
  v_pay public.stay_payments;
  v_paid numeric;
begin
  if not (select private.stays_admin()) then
    raise exception 'Only an admin can mark a payment checked' using errcode = '42501';
  end if;
  update public.stay_payments set checked_at = coalesce(checked_at, now()), checked_by = coalesce(checked_by, (select auth.uid())),
    amount = coalesce(p_amount, amount)
   where id = p_payment returning * into v_pay;
  if v_pay.id is null then raise exception 'No such payment' using errcode = 'P0002'; end if;
  select coalesce(sum(amount), 0) into v_paid from public.stay_payments where stay_id = v_pay.stay_id and checked_at is not null;
  select * into v from public.stays where id = v_pay.stay_id;
  if v.stage in ('confirmed', 'deposit_paid', 'fully_paid') then
    update public.stays set
      stage = case when v.total_amount is not null and v_paid >= v.total_amount then 'fully_paid' else 'deposit_paid' end,
      hold_until = null
     where id = v.id returning * into v;
  end if;
  insert into public.stay_events (stay_id, by, kind, data)
  values (v_pay.stay_id, (select auth.uid()), 'checked', jsonb_build_object('payment', p_payment, 'amount', v_pay.amount, 'paid', v_paid));
  return v;
end $$;

revoke all on function public.stay_confirm(uuid, numeric, numeric, int, text, text, text), public.stay_decline(uuid, text),
  public.stay_payment_check(uuid, numeric) from public, anon;
grant execute on function public.stay_confirm(uuid, numeric, numeric, int, text, text, text), public.stay_decline(uuid, text),
  public.stay_payment_check(uuid, numeric) to authenticated;

-- Forget what is due: declined requests after 6 months, phone, arrival and emergency contact after 12.
-- A placeholder profile is left alone (it may hold other stays); deleting it is an admin's call.
create or replace function private.stays_forget()
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare v_stays int; v_contacts int; v_emergency int;
begin
  delete from public.stay_contacts where purge_after is not null and purge_after <= current_date;
  get diagnostics v_contacts = row_count;
  delete from public.stay_emergency where purge_after is not null and purge_after <= current_date;
  get diagnostics v_emergency = row_count;
  delete from public.stays where purge_after is not null and purge_after <= current_date;
  get diagnostics v_stays = row_count;
  delete from public.stay_request_log where at < now() - interval '30 days';
  return jsonb_build_object('stays', v_stays, 'contacts', v_contacts, 'emergency', v_emergency);
end $$;
revoke all on function private.stays_forget() from public, anon, authenticated;

-- ── Placeholder profiles (v4.118's approved = false), made by the server ──────

-- The profile that already has this email, if any: for the server only (the service role), after the guest has
-- proven the address by opening their private link, or when an admin adds a stay. Never callable from a browser,
-- so nobody can use it to learn whether an email has an account.
create or replace function public.stays_profile_by_email(p_email text)
 returns table (id uuid, placeholder boolean)
 language sql stable security definer set search_path to ''
as $$
  select p.id, not p.approved as placeholder
    from auth.users u join public.user_profiles p on p.id = u.id
   where lower(u.email) = lower(trim(p_email))
   limit 1
$$;
revoke all on function public.stays_profile_by_email(text) from public, anon, authenticated;
grant execute on function public.stays_profile_by_email(text) to service_role;

-- ── Screenshots of payments: a private bucket, the team reads ─────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stay-payments', 'stay-payments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "stay payments: the team reads screenshots" on storage.objects;
create policy "stay payments: the team reads screenshots" on storage.objects for select to authenticated
  using (bucket_id = 'stay-payments' and (select private.stays_host()));
-- Uploads come through the server (the service role); nobody writes here from a browser

comment on table public.stays is 'One stay: who booked, dates, the room wanted (or the waiting list), the stage, the deal. modules/m20-stays';
comment on table public.stay_contacts is 'Phone and arrival details per person: admins and the hospitality lead only. Forgotten 12 months after the stay';
comment on table public.stay_emergency is 'Emergency contact per person: admins and stay_settings.general_managers only';
