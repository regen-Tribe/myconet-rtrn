-- Booked before: a stay booked before the community used Stays, whose money is kept elsewhere (Protopia, 29 Nov 2026:
-- 11 future stays brought in from room bookings on 21–22 Nov showed as Fully paid with no total and no payment; the
-- money is in the team's own sheet).
--
-- A flag, not a stage: the stay keeps its stage (Fully paid, then Ready to arrive, On site, Departed), so it holds its
-- bed, counts as here for presence and the member tiers, and the daily job moves it as before. Screens show the status
-- "Booked before" while it's Fully paid, and leave the stay out of every money figure ("Money in <stays.sheetName>"):
-- no Still to pay, no estimate, no payment reminder. An admin who records the money in the portal instead clears it.
--
-- private.stay_from_booking marks the stays it brings in ahead of today the same way, and no longer writes "Booked
-- before Stays; money handled outside" into the deal note (guests read the deal note). Safe to run again.

alter table public.stays add column if not exists booked_before boolean not null default false;
comment on column public.stays.booked_before is
  'Booked before the community used Stays: the money is kept outside the portal (the team''s sheet). Left out of every money figure; cleared when an admin records the money here.';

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

  -- Ahead of today: Booked before (the money was handled outside, so nothing asks for payment). Was plain Fully paid
  insert into public.stays (booker_id, entered_via, check_in, check_out, item_id, booking_id, stage, booked_before,
                            source_channel, deal_note, created_at)
  values (v_b.user_id, 'hand', v_in, v_out, v_b.item_id, v_b.id, v_stage, v_stage = 'fully_paid', 'bookings',
          case when v_stage = 'on_site' then 'Booked before Stays; money handled outside' end, v_b.created_at)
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
          jsonb_build_object('booking_id', v_b.id, 'stage', v_stage, 'booked_before', v_stage = 'fully_paid'));
  return v_stay;
end $$;
revoke all on function private.stay_from_booking(uuid) from public, anon, authenticated;
