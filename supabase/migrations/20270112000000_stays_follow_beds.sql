-- The stay is the truth; the room booking is its bed (member tiers, workstream 5.B, 28 Nov 2026).
--
-- Tested on the live database in a rolled-back transaction with test accounts, the rule had four gaps:
--   1. A stay made in the portal (booking link, form, or by hand in Stays) didn't notice when its bed was cancelled
--      or moved in Bookings: it kept its old dates, and the bed was free for someone else.
--   2. A stay moved to Cancelled by hand (status menu, People chip) kept its bed booked.
--   3. A stay brought in from Bookings whose guest had already arrived became Cancelled when its bed was cancelled,
--      so the person stopped counting as having stayed (extended community).
--   4. With member tiers off (as today), nothing followed at all, so the 27 imported stays drifted from Bookings.
--
-- Now:
--   · Bookings → stay (any stay that has the booking, tiers on or off; a stay is still only *made* from a booking
--     with tiers on):
--       new dates or room → the stay follows, with a line in its log;
--       cancelled / declined → a stay from Bookings becomes Not coming (Departed today if the guest had arrived);
--       a stay from the portal keeps its status and gets a warning in its log: it has no bed now.
--     Only a change made to the booking in that update counts, so a stay whose dates the team changed on its page
--     (waiting for Confirm) is never pulled back to the old bed.
--   · Stay → bed:
--       moved to Not coming → its bed is cancelled (as stay_decline and the guest's Cancel already do);
--       moved to Departed before its last night → the stay and its bed end today (the old date goes in the log).
-- Closed stays (Departed, Not coming) never change from Bookings. Safe to run again.

-- ── Bookings → stay ───────────────────────────────────────────────────────────
create or replace function private.stays_follow_booking()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare
  v_stay public.stays;
  v_today date := private.community_today();
  v_in date := private.booking_day(new.starts_at);
  v_out date := private.booking_day(new.ends_at);
begin
  select * into v_stay from public.stays where booking_id = new.id;
  if v_stay.id is null then
    -- Only with the tiers on does a room confirmed straight in Bookings make a stay
    if private.tiers_on() then perform private.stay_from_booking(new.id); end if;
    return null;
  end if;
  if tg_op <> 'UPDATE' or v_stay.stage in ('left', 'not_coming') then return null; end if;

  if new.status in ('cancelled', 'declined') and old.status in ('pending', 'confirmed') then
    if v_stay.source_channel = 'bookings' and v_stay.entered_via = 'hand' then
      if v_stay.stage = 'on_site' or (v_stay.check_in <= v_today and v_stay.stage in ('arriving', 'fully_paid', 'deposit_paid', 'confirmed')) then
        update public.stays set stage = 'left' where id = v_stay.id;
      else
        update public.stays set stage = 'not_coming', closed_as = 'cancelled' where id = v_stay.id;
      end if;
    else
      insert into public.stay_events (stay_id, by, kind, body, data)
      values (v_stay.id, (select auth.uid()), 'warning',
              'The room booking was cancelled: this stay has no bed now. Pick a room and confirm again, or move the stay to Cancelled.',
              jsonb_build_object('booking_id', new.id, 'booking_status', new.status));
    end if;
  elsif new.status = 'confirmed' and v_out > v_in
        and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at
             or new.item_id is distinct from old.item_id)
        and (v_in is distinct from v_stay.check_in or v_out is distinct from v_stay.check_out
             or new.item_id is distinct from v_stay.item_id) then
    update public.stays set check_in = v_in, check_out = v_out, item_id = new.item_id where id = v_stay.id;
    insert into public.stay_events (stay_id, by, kind, body, data)
    values (v_stay.id, (select auth.uid()), 'changed', 'Room or dates changed in Bookings: the stay follows its bed',
            jsonb_build_object('booking_id', new.id, 'from', jsonb_build_object('check_in', v_stay.check_in, 'check_out', v_stay.check_out, 'item_id', v_stay.item_id),
                               'to', jsonb_build_object('check_in', v_in, 'check_out', v_out, 'item_id', new.item_id)));
  end if;
  return null;
end $$;
revoke all on function private.stays_follow_booking() from public, anon, authenticated;

drop trigger if exists stays_follow_booking on public.bookings;
create constraint trigger stays_follow_booking after insert or update on public.bookings
  deferrable initially deferred for each row execute function private.stays_follow_booking();

-- ── Stay → bed ────────────────────────────────────────────────────────────────
-- Departed before the last night: the stay ends today. Runs after stays_guard (triggers fire by name), so the
-- hospitality lead's limits are checked on what they asked for, not on this date.
create or replace function private.stays_left_early()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare v_today date;
begin
  if new.stage = 'left' and old.stage is distinct from 'left' then
    v_today := private.community_today();
    if new.check_in < v_today and new.check_out > v_today then new.check_out := v_today; end if;
  end if;
  return new;
end $$;
revoke all on function private.stays_left_early() from public, anon, authenticated;

drop trigger if exists stays_left_early on public.stays;
create trigger stays_left_early before update on public.stays
  for each row execute function private.stays_left_early();

-- Not coming lets the bed go; Departed early shortens it. The bed's own trigger then sees a closed stay and stops.
create or replace function private.stays_free_bed()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.booking_id is null or new.stage is not distinct from old.stage then return null; end if;
  if new.stage = 'not_coming' then
    update public.bookings set status = 'cancelled' where id = new.booking_id and status in ('pending', 'confirmed');
  elsif new.stage = 'left' and new.check_out < old.check_out then
    insert into public.stay_events (stay_id, by, kind, body, data)
    values (new.id, (select auth.uid()), 'changed', 'Departed early: the stay and its bed now end today',
            jsonb_build_object('was_check_out', old.check_out, 'check_out', new.check_out));
    begin
      update public.bookings set ends_at = (new.check_out::timestamp at time zone 'UTC')
       where id = new.booking_id and status in ('pending', 'confirmed')
         and ends_at > (new.check_out::timestamp at time zone 'UTC')
         and starts_at < (new.check_out::timestamp at time zone 'UTC');
    exception when others then
      -- Someone who may not change the bed (the daily job, a lead): the stay still moves; the team shortens the bed
      insert into public.stay_events (stay_id, kind, body)
      values (new.id, 'warning', 'Departed early, but the bed couldn''t be shortened: free it in Bookings');
    end;
  end if;
  return null;
end $$;
revoke all on function private.stays_free_bed() from public, anon, authenticated;

drop trigger if exists stays_free_bed on public.stays;
create trigger stays_free_bed after update on public.stays
  for each row execute function private.stays_free_bed();
