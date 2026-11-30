-- Member tiers: where someone is, read from stays and room bookings (Sonia, 28 Nov 2026; Protopia first).
--
--   Explorer            hasn't joined, no stay
--   Guest               has a stay that hasn't started, hasn't joined
--   On site             a stay or room booking covers today (the community's date)
--   Extended community  joined (joining member and up) or stayed before; not here now
--
-- Roles still decide what someone may do; the tier is never stored, so it can't go stale. Who sees whom:
--   visitors, explorers, guests   two numbers only: people on site now, members (public.tier_counts)
--   extended community            people on site: shown ones in full, hidden ones by name only
--   on site                       people on site: shown ones in full, hidden ones by name and photo
--   admins, the hospitality lead  everyone
-- "Shown" is the person's own switch, user_profiles.show_to_members (20270101000000_join_at_once.sql).
--
-- Bookings decide, and the team can say otherwise (Sonia, 28 Nov: someone who lives on site with no booking; a test
-- account): public.presence, set by admins and the hospitality lead with a note, logged in presence_log.
--
-- Also: today's room bookings become stays (private.stays_from_bookings, run once by the community after a dry
-- run), and, where the community turns it on, a room booked straight in Bookings gets its stay from then on.
-- Nothing here runs for a community that doesn't turn it on: community_settings.member_tiers is off by default.

-- ── The community's switch and its calendar ───────────────────────────────────
alter table public.community_settings add column if not exists member_tiers boolean not null default false;
alter table public.community_settings add column if not exists time_zone text not null default 'UTC';
alter table public.community_settings drop constraint if exists community_settings_time_zone_check;
alter table public.community_settings add constraint community_settings_time_zone_check
  check (time_zone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$' and length(time_zone) <= 60);
comment on column public.community_settings.member_tiers is
  'On: the tiers (on site, extended community) and room bookings followed by stays. Only admins change it.';
comment on column public.community_settings.time_zone is
  'The community''s time zone (IANA), for "today": who is on site now.';

-- Today, where the community is
create or replace function private.community_today()
 returns date language sql stable security definer set search_path to ''
as $$
  select (now() at time zone coalesce((select time_zone from public.community_settings where id), 'UTC'))::date
$$;
revoke all on function private.community_today() from public, anon, authenticated;

-- A room booking's nights are stored local midnight to midnight as UTC (stay_confirm, the bookings form)
create or replace function private.booking_day(p timestamptz)
 returns date language sql immutable set search_path to ''
as $$ select (p at time zone 'UTC')::date $$;
revoke all on function private.booking_day(timestamptz) from public, anon, authenticated;

create or replace function private.tiers_on()
 returns boolean language sql stable security definer set search_path to ''
as $$ select coalesce((select member_tiers from public.community_settings where id), false) $$;
revoke all on function private.tiers_on() from public, anon, authenticated;

-- ── The team's word over the bookings ─────────────────────────────────────────
-- on_site: on site whatever the bookings say (someone on the team who lives here with no booking), from `starts_on`
--          until `ends_on` (none: until changed)
-- away:    not on site even if a booking covers the day (left early, the booking not yet corrected)
-- test:    a test account: left out of every list and number
create table if not exists public.presence (
  profile_id  uuid primary key references public.user_profiles(id) on delete cascade,
  presence    text not null check (presence in ('on_site', 'away', 'test')),
  starts_on   date not null default current_date,
  ends_on     date,
  note        text not null check (length(trim(note)) between 1 and 300),
  set_by      uuid references public.user_profiles(id) on delete set null,
  set_at      timestamptz not null default now(),
  check (ends_on is null or ends_on > starts_on)
);
alter table public.presence enable row level security;
revoke all on public.presence from anon;
drop policy if exists "presence: the team reads" on public.presence;
create policy "presence: the team reads" on public.presence for select to authenticated
  using ((select private.stays_host()));
-- Writes only through public.set_presence

create table if not exists public.presence_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  profile_id  uuid references public.user_profiles(id) on delete cascade,
  presence    text,          -- null: back to what the bookings say
  starts_on   date,
  ends_on     date,
  note        text check (length(note) <= 300),
  by          uuid references public.user_profiles(id) on delete set null
);
alter table public.presence_log enable row level security;
revoke all on public.presence_log from anon;
drop policy if exists "presence log: the team reads" on public.presence_log;
create policy "presence log: the team reads" on public.presence_log for select to authenticated
  using ((select private.stays_host()));

comment on table public.presence is 'The team''s word over the room bookings: on site, away, or a test account. Member tiers (20270108000000)';
comment on table public.presence_log is 'Every change to public.presence: who, when, what, why';

-- The team's word that applies today, per person
create or replace function private.presence_today()
 returns table (profile_id uuid, presence text, ends_on date)
 language sql stable security definer set search_path to ''
as $$
  select p.profile_id, p.presence, p.ends_on from public.presence p
   where p.presence = 'test'
      or (p.starts_on <= private.community_today() and (p.ends_on is null or p.ends_on > private.community_today()))
$$;
revoke all on function private.presence_today() from public, anon, authenticated;

-- ── Who is on site today ──────────────────────────────────────────────────────
-- Everyone on a booked stay whose dates cover today (companions and children too), and the person on a confirmed
-- room booking with no stay; the team's word (public.presence) adds or takes away. Dates decide, not the stage, so a late "On site" tap hides nobody. One row per
-- person; `profile_id` is null for a companion with no profile.
create or replace function private.on_site_now()
 returns table (profile_id uuid, person_id uuid, first_name text, last_name text, is_child boolean, until date)
 language sql stable security definer set search_path to ''
as $$
  with today as (select private.community_today() as d),
  rows as (
    select p.profile_id, p.id as person_id, p.first_name, p.last_name, p.is_child, s.check_out as until
      from public.stays s join public.stay_people p on p.stay_id = s.id, today
     where s.stage in ('confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site')
       and s.check_in <= today.d and s.check_out > today.d
    union all
    select b.user_id, null, null, null, false, private.booking_day(b.ends_at)
      from public.bookings b join public.booking_items i on i.id = b.item_id, today
     where i.category = 'accommodation' and b.status = 'confirmed'
       and private.booking_day(b.starts_at) <= today.d and private.booking_day(b.ends_at) > today.d
       and not exists (select 1 from public.stays s where s.booking_id = b.id)
  )
  , said as (select * from private.presence_today())
  select distinct on (coalesce(r.profile_id, r.person_id)) r.profile_id, r.person_id, r.first_name, r.last_name, r.is_child, r.until
    from (
      select * from rows
       where rows.profile_id is null
          or not exists (select 1 from said s where s.profile_id = rows.profile_id and s.presence in ('away', 'test'))
      union all
      select s.profile_id, null, null, null, false, s.ends_on from said s where s.presence = 'on_site'
    ) r
   order by coalesce(r.profile_id, r.person_id), r.until desc nulls first
$$;
revoke all on function private.on_site_now() from public, anon, authenticated;

-- Has stayed (a stay or room booking that started on or before today and wasn't called off)
create or replace function private.has_stayed(p uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (
      select 1 from public.stays s join public.stay_people sp on sp.stay_id = s.id
       where sp.profile_id = p and s.stage in ('confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site', 'left')
         and s.check_in <= private.community_today())
    or exists (
      select 1 from public.bookings b join public.booking_items i on i.id = b.item_id
       where b.user_id = p and i.category = 'accommodation' and b.status = 'confirmed'
         and private.booking_day(b.starts_at) <= private.community_today())
$$;
revoke all on function private.has_stayed(uuid) from public, anon, authenticated;

-- One person's tier: on_site · extended · guest · explorer
create or replace function private.tier_of(p uuid)
 returns text language sql stable security definer set search_path to ''
as $$
  select case
    when p is null then 'explorer'
    when exists (select 1 from private.on_site_now() o where o.profile_id = p) then 'on_site'
    when (select role from public.user_profiles where id = p) in ('joining', 'member', 'circle_lead', 'project_lead', 'advisor', 'admin')
      or private.has_stayed(p) then 'extended'
    when exists (
      select 1 from public.stays s join public.stay_people sp on sp.stay_id = s.id
       where sp.profile_id = p and s.stage in ('new', 'talking', 'call_booked', 'waiting_list', 'confirmed', 'deposit_paid', 'fully_paid', 'arriving'))
      then 'guest'
    else 'explorer'
  end
$$;
revoke all on function private.tier_of(uuid) from public, anon, authenticated;

-- The team sees everyone: admins and the hospitality lead (20270104000000_stays.sql)
create or replace function private.tiers_team()
 returns boolean language sql stable security definer set search_path to ''
as $$ select coalesce((select private.stays_host()), false) $$;
revoke all on function private.tiers_team() from public, anon, authenticated;

-- ── For other parts of the portal (profile visibility) ────────────────────────
-- The viewer has joined (joining member and up), and isn't a test account
create or replace function private.viewer_joined()
 returns boolean language sql stable security definer set search_path to ''
as $$
  select coalesce((select role in ('joining', 'member', 'circle_lead', 'project_lead', 'advisor', 'admin') and approved
                     from public.user_profiles where id = (select auth.uid())), false)
$$;
-- The viewer and this person are both on site today
create or replace function private.both_on_site(p_owner uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select (select auth.uid()) is not null and p_owner is not null
     and exists (select 1 from private.on_site_now() o where o.profile_id = (select auth.uid()))
     and exists (select 1 from private.on_site_now() o where o.profile_id = p_owner)
$$;
revoke all on function private.viewer_joined(), private.both_on_site(uuid) from public, anon;
grant execute on function private.viewer_joined(), private.both_on_site(uuid) to authenticated;

-- ── The team says where someone is ────────────────────────────────────────────
-- Admins and the hospitality lead: on_site · away · test, with a note (and dates); null clears it. Logged.
create or replace function public.set_presence(p_profile uuid, p_presence text, p_note text default null,
                                               p_starts_on date default null, p_ends_on date default null)
 returns void language plpgsql security definer set search_path to ''
as $$
begin
  if not coalesce(private.stays_host(), false) then
    raise exception 'Only admins and the hospitality lead can say where someone is' using errcode = '42501';
  end if;
  if p_presence is null then
    delete from public.presence where profile_id = p_profile;
  else
    if p_presence not in ('on_site', 'away', 'test') then
      raise exception 'On site, away or test' using errcode = '22023';
    end if;
    if nullif(trim(p_note), '') is null then
      raise exception 'Say why, in a few words' using errcode = '22023';
    end if;
    insert into public.presence (profile_id, presence, starts_on, ends_on, note, set_by, set_at)
    values (p_profile, p_presence, coalesce(p_starts_on, private.community_today()), p_ends_on, trim(p_note), (select auth.uid()), now())
    on conflict (profile_id) do update set presence = excluded.presence, starts_on = excluded.starts_on,
      ends_on = excluded.ends_on, note = excluded.note, set_by = excluded.set_by, set_at = excluded.set_at;
  end if;
  insert into public.presence_log (profile_id, presence, starts_on, ends_on, note, by)
  values (p_profile, p_presence, case when p_presence is not null then coalesce(p_starts_on, private.community_today()) end,
          p_ends_on, nullif(trim(p_note), ''), (select auth.uid()));
end $$;
revoke all on function public.set_presence(uuid, text, text, date, date) from public, anon;
grant execute on function public.set_presence(uuid, text, text, date, date) to authenticated;

-- ── What the screens may ask ──────────────────────────────────────────────────

-- The two numbers everyone may see, visitors too: people on site now (companions and children included, with or
-- without an account) and members (everyone who has joined, shown or hidden). Nothing else.
create or replace function public.tier_counts()
 returns table (on_site int, members int)
 language sql stable security definer set search_path to ''
as $$
  select (select count(*)::int from private.on_site_now()),
         (select count(*)::int from public.user_profiles
           where approved and role in ('joining', 'member', 'circle_lead', 'project_lead', 'advisor', 'admin')
             and not exists (select 1 from public.presence t where t.profile_id = user_profiles.id and t.presence = 'test'))
   where private.tiers_on()
$$;
revoke all on function public.tier_counts() from public;
grant execute on function public.tier_counts() to anon, authenticated;

-- Your own tier, and the dates that go with it: until (on site), next arrival (guest or a coming stay)
create or replace function public.my_tier()
 returns table (tier text, until date, next_arrival date)
 language sql stable security definer set search_path to ''
as $$
  select private.tier_of((select auth.uid())),
         (select o.until from private.on_site_now() o where o.profile_id = (select auth.uid()) limit 1),
         (select min(s.check_in) from public.stays s join public.stay_people sp on sp.stay_id = s.id
           where sp.profile_id = (select auth.uid()) and s.check_in > private.community_today()
             and s.stage in ('confirmed', 'deposit_paid', 'fully_paid', 'arriving'))
   where (select auth.uid()) is not null and private.tiers_on()
$$;
revoke all on function public.my_tier() from public, anon;
grant execute on function public.my_tier() to authenticated;

-- Who is on site now, for the people who may know: the extended community, people on site, the team. Shown
-- people come with their photo and username (their profile opens); hidden people with their name only, and their
-- photo for someone who is on site too (Sonia, 28 Nov: "their info is kept private except the name … visible to
-- other on site members … for members it is only name"; "yes, the person's photo"). Children aren't listed, only
-- counted. Explorers, guests and visitors get no rows: the numbers are theirs.
create or replace function public.people_on_site()
 returns table (id uuid, first_name text, last_name text, avatar_url text, username text, shown boolean, is_me boolean)
 language plpgsql stable security definer set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_team boolean;
  v_tier text;
begin
  if v_me is null or not private.tiers_on() then return; end if;
  v_team := private.tiers_team();
  v_tier := private.tier_of(v_me);
  if not v_team and v_tier not in ('on_site', 'extended') then return; end if;
  return query
    select o.profile_id,
           coalesce(nullif(trim(up.first_name), ''), o.first_name),
           coalesce(up.last_name, o.last_name),
           case when v_team or coalesce(up.show_to_members, false) or v_tier = 'on_site' or o.profile_id = v_me
                then up.avatar_url end,
           case when v_team or coalesce(up.show_to_members, false) or o.profile_id = v_me then up.username end,
           coalesce(up.show_to_members, false) and coalesce(up.approved, false),
           o.profile_id = v_me
      from private.on_site_now() o
      left join public.user_profiles up on up.id = o.profile_id
     where not o.is_child
     order by 2, 3;
end $$;
revoke all on function public.people_on_site() from public, anon;
grant execute on function public.people_on_site() to authenticated;

-- "Stayed at <community>: Mar–May 2026": the months of someone's stays and room bookings that have started,
-- stays next to each other joined. Months only: never the room, the price or the exact days. For the person, the
-- team, and members who may see the profile (it's shown).
create or replace function public.stayed_months(p_profile uuid)
 returns table (from_month date, to_month date, now_here boolean)
 language plpgsql stable security definer set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_today date := private.community_today();
begin
  if v_me is null or p_profile is null or not private.tiers_on() then return; end if;
  if not (v_me = p_profile or private.tiers_team()
          or (private.tier_of(v_me) in ('on_site', 'extended')
              and exists (select 1 from public.user_profiles where id = p_profile and show_to_members and approved))) then
    return;
  end if;
  return query
    with spans as (
      select s.check_in as a, s.check_out as b
        from public.stays s join public.stay_people sp on sp.stay_id = s.id
       where sp.profile_id = p_profile and s.check_in <= v_today and s.check_out is not null
         and s.stage in ('confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site', 'left')
      union all
      select private.booking_day(b.starts_at), private.booking_day(b.ends_at)
        from public.bookings b join public.booking_items i on i.id = b.item_id
       where b.user_id = p_profile and i.category = 'accommodation' and b.status = 'confirmed'
         and private.booking_day(b.starts_at) <= v_today
         and not exists (select 1 from public.stays s where s.booking_id = b.id)
    ),
    ordered as (
      select a, b, case when a <= max(b) over (order by a, b rows between unbounded preceding and 1 preceding) + 1
                        then 0 else 1 end as starts_new
        from spans
    ),
    grouped as (select a, b, sum(starts_new) over (order by a, b) as g from ordered)
    -- A stay that hasn't ended counts up to today
    select date_trunc('month', min(a))::date, date_trunc('month', least(max(b), v_today + 1) - 1)::date,
           bool_or(a <= v_today and b > v_today)
      from grouped group by g order by 1;
end $$;
revoke all on function public.stayed_months(uuid) from public, anon;
grant execute on function public.stayed_months(uuid) to authenticated;

-- ── Room bookings become stays ────────────────────────────────────────────────

-- One confirmed room booking → one stay, unless a stay already has it (stay_confirm's own bookings). On site if
-- it covers today, Left if it ended, Fully paid if it's ahead (money was handled before Stays, so the daily job
-- moves it to Arriving and nothing asks for payment). No email is sent, no hold or deal is set. The booking's note
-- goes into the stay's log: a shared room's second person is named there, for the team to add. Returns the stay.
create or replace function private.stay_from_booking(p_booking uuid)
 returns uuid language plpgsql security definer set search_path to ''
as $$
declare
  v_b public.bookings;
  v_cat text;
  v_in date; v_out date; v_today date := private.community_today();
  v_stage text;
  v_stay uuid;
  v_prof public.user_profiles;
  v_email text;
begin
  select * into v_b from public.bookings where id = p_booking;
  select category into v_cat from public.booking_items where id = v_b.item_id;
  if v_b.id is null or v_b.status <> 'confirmed' or v_cat is distinct from 'accommodation' then return null; end if;
  if exists (select 1 from public.stays where booking_id = v_b.id) then return null; end if;
  v_in := private.booking_day(v_b.starts_at);
  v_out := private.booking_day(v_b.ends_at);
  if v_out <= v_in then return null; end if;
  v_stage := case when v_out <= v_today then 'left' when v_in <= v_today then 'on_site' else 'fully_paid' end;

  insert into public.stays (booker_id, entered_via, check_in, check_out, item_id, booking_id, stage,
                            source_channel, deal_note, created_at)
  values (v_b.user_id, 'hand', v_in, v_out, v_b.item_id, v_b.id, v_stage, 'bookings',
          case when v_stage <> 'left' then 'Booked before Stays; money handled outside' end, v_b.created_at)
  returning id into v_stay;

  select * into v_prof from public.user_profiles where id = v_b.user_id;
  -- Placeholder people with no real address (ghost profiles, @unclaimed.…invalid) get no email: never mailed
  select lower(u.email) into v_email from auth.users u
   where u.id = v_b.user_id and coalesce(u.raw_app_meta_data->>'ghost', '') <> 'true'
     and u.email !~* '@unclaimed\.' and u.email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$';
  insert into public.stay_people (stay_id, profile_id, is_booker, first_name, last_name, email)
  values (v_stay, v_prof.id, true,
          left(coalesce(nullif(trim(v_prof.first_name), ''), nullif(trim(v_prof.username), ''), 'Guest'), 80),
          left(nullif(trim(v_prof.last_name), ''), 80), v_email);

  insert into public.stay_events (stay_id, kind, body, data)
  values (v_stay, 'created', 'Brought in from Bookings' || coalesce(': ' || left(nullif(trim(v_b.note), ''), 1900), ''),
          jsonb_build_object('booking_id', v_b.id, 'stage', v_stage));
  return v_stay;
end $$;
revoke all on function private.stay_from_booking(uuid) from public, anon, authenticated;

-- Once, after a dry run: every confirmed room booking with no stay yet. Safe to run again (it skips bookings a stay
-- already has). p_apply = false changes nothing and says what it would do.
create or replace function private.stays_from_bookings(p_apply boolean default false)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  v_today date := private.community_today();
  v_counts jsonb;
  v_made int := 0;
  r record;
begin
  select jsonb_build_object(
      'today', v_today,
      'on_site', count(*) filter (where private.booking_day(b.starts_at) <= v_today and private.booking_day(b.ends_at) > v_today),
      'left', count(*) filter (where private.booking_day(b.ends_at) <= v_today),
      'coming', count(*) filter (where private.booking_day(b.starts_at) > v_today),
      'no_nights', count(*) filter (where private.booking_day(b.ends_at) <= private.booking_day(b.starts_at)),
      'with_note', count(*) filter (where nullif(trim(b.note), '') is not null),
      'pending_left_out', (select count(*) from public.bookings pb join public.booking_items pi on pi.id = pb.item_id
                            where pi.category = 'accommodation' and pb.status = 'pending'
                              and not exists (select 1 from public.stays s where s.booking_id = pb.id)),
      'already_stays', (select count(*) from public.stays s join public.bookings sb on sb.id = s.booking_id))
    into v_counts
    from public.bookings b join public.booking_items i on i.id = b.item_id
   where i.category = 'accommodation' and b.status = 'confirmed'
     and not exists (select 1 from public.stays s where s.booking_id = b.id);
  if p_apply then
    for r in select b.id from public.bookings b join public.booking_items i on i.id = b.item_id
              where i.category = 'accommodation' and b.status = 'confirmed'
                and not exists (select 1 from public.stays s where s.booking_id = b.id)
              order by b.starts_at loop
      if private.stay_from_booking(r.id) is not null then v_made := v_made + 1; end if;
    end loop;
  end if;
  return v_counts || jsonb_build_object('applied', p_apply, 'made', v_made);
end $$;
revoke all on function private.stays_from_bookings(boolean) from public, anon, authenticated;

-- From then on (the community's switch on): a room confirmed straight in Bookings gets its stay at the end of the
-- transaction, so stay_confirm, which books the room and then sets stays.booking_id, never gets a second one. A
-- stay that came from Bookings follows its booking: new dates, or Not coming when the booking is cancelled.
create or replace function private.stays_follow_booking()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare v_stay public.stays;
begin
  if not private.tiers_on() then return null; end if;
  select * into v_stay from public.stays where booking_id = new.id;
  if v_stay.id is null then
    perform private.stay_from_booking(new.id);
  elsif v_stay.source_channel = 'bookings' and v_stay.entered_via = 'hand' then
    if new.status in ('cancelled', 'declined') and v_stay.stage not in ('left', 'not_coming') then
      update public.stays set stage = 'not_coming', closed_as = 'cancelled' where id = v_stay.id;
    elsif new.status = 'confirmed' and (private.booking_day(new.starts_at) is distinct from v_stay.check_in
                                        or private.booking_day(new.ends_at) is distinct from v_stay.check_out
                                        or new.item_id is distinct from v_stay.item_id)
          and private.booking_day(new.ends_at) > private.booking_day(new.starts_at) then
      update public.stays set check_in = private.booking_day(new.starts_at), check_out = private.booking_day(new.ends_at),
                              item_id = new.item_id
       where id = v_stay.id;
    end if;
  end if;
  return null;
end $$;
revoke all on function private.stays_follow_booking() from public, anon, authenticated;

drop trigger if exists stays_follow_booking on public.bookings;
create constraint trigger stays_follow_booking after insert or update on public.bookings
  deferrable initially deferred for each row execute function private.stays_follow_booking();
