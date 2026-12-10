-- Guests ask for other dates on a booked stay (Sonia, 8 Dec 2026: a guest on site "can't change the date of my
-- departure"; until now only an admin could, with Change dates).
--
--   · stays.asked_check_in / asked_check_out / asked_at / asked_note: the dates the booker asked for on their private
--     link (Change your dates), when, and their line to the team. Empty when nothing is asked. The nights aren't held
--     while the team decides (Sonia, 8 Dec: "not holding them for now"); the bookings' own no-overlap rule decides at
--     approval.
--   · public.stay_change_dates clears the ask whenever a stay's dates change (Approve, Change dates, dragging it on
--     the Bookings calendar): the dates the team set answer it. Otherwise unchanged from 20270125000000.
-- The guest's side writes with the service role after the private link's token is checked (/api/stays/link/…/dates);
-- the team's Decline clears the ask the same way, after checking it's an admin.
-- Safe to run again.

alter table public.stays add column if not exists asked_check_in date;
alter table public.stays add column if not exists asked_check_out date;
alter table public.stays add column if not exists asked_at timestamptz;
alter table public.stays add column if not exists asked_note text;

do $$ begin
  alter table public.stays add constraint stays_asked_dates_check
    -- Both days or neither (a CHECK lets NULL through, so say it twice), leaving after arriving
    check ((asked_check_in is null) = (asked_check_out is null) and (asked_check_in is null or asked_check_in < asked_check_out));
exception when duplicate_object then null; end $$;

create or replace function public.stay_change_dates(p_stay uuid, p_check_in date, p_check_out date)
 returns void language plpgsql security definer set search_path to ''
as $$
declare
  v public.stays;
  v_in date;
  v_out date;
  v_today date := private.community_today();
begin
  if not (select private.stays_admin()) then
    raise exception 'Only an admin can change a stay''s dates' using errcode = '42501';
  end if;
  if p_check_in is null or p_check_out is null or p_check_in >= p_check_out then
    raise exception 'Leaving is after arriving' using errcode = '22023';
  end if;
  select * into v from public.stays where id = p_stay for update;
  if v.id is null then raise exception 'No such stay' using errcode = 'P0002'; end if;
  if v.stage not in ('confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site') then
    raise exception 'Only a booked stay changes its dates here' using errcode = '22023';
  end if;
  if v.stage = 'on_site' and p_check_in > v_today then
    raise exception 'They''re on site: they can''t arrive after today' using errcode = '22023';
  end if;
  if v.check_in is not distinct from p_check_in and v.check_out is not distinct from p_check_out then return; end if;

  -- The new dates answer whatever the guest asked for
  update public.stays set check_in = p_check_in, check_out = p_check_out,
         asked_check_in = null, asked_check_out = null, asked_at = null, asked_note = null
   where id = p_stay;

  if v.booking_id is not null and exists (select 1 from public.bookings where id = v.booking_id and status in ('pending', 'confirmed')) then
    -- The room covers everyone still in it (LEAST and GREATEST skip the nulls of a room this stay has alone)
    select least(p_check_in, min(check_in)), greatest(p_check_out, max(check_out)) into v_in, v_out
      from public.stays where booking_id = v.booking_id and id <> p_stay and stage not in ('left', 'not_coming');
    perform set_config('myconet.stay_moves_bed', v.booking_id::text, true);
    -- Midnight UTC to midnight UTC, as stay_confirm and the bookings form do ([) ranges: back-to-back stays don't clash)
    update public.bookings
       set starts_at = (v_in::timestamp at time zone 'UTC'), ends_at = (v_out::timestamp at time zone 'UTC')
     where id = v.booking_id
       and (starts_at, ends_at) is distinct from ((v_in::timestamp at time zone 'UTC'), (v_out::timestamp at time zone 'UTC'));
  end if;

  insert into public.stay_events (stay_id, by, kind, body, data)
  values (p_stay, (select auth.uid()), 'changed',
          'Dates changed: ' || coalesce(to_char(v.check_in, 'FMDD Mon'), '?') || '–' || coalesce(to_char(v.check_out, 'FMDD Mon'), '?')
            || ' → ' || to_char(p_check_in, 'FMDD Mon') || '–' || to_char(p_check_out, 'FMDD Mon')
            || case when v.booking_id is not null then ', the room with them' else '' end,
          jsonb_build_object('booking_id', v.booking_id,
                             'from', jsonb_build_object('check_in', v.check_in, 'check_out', v.check_out),
                             'to', jsonb_build_object('check_in', p_check_in, 'check_out', p_check_out)));

  -- Left already: Departed, as the daily job would tomorrow
  if v.stage = 'on_site' and p_check_out < v_today then
    update public.stays set stage = 'left' where id = p_stay;
  end if;
end $$;
revoke all on function public.stay_change_dates(uuid, date, date) from public, anon;
grant execute on function public.stay_change_dates(uuid, date, date) to authenticated;
