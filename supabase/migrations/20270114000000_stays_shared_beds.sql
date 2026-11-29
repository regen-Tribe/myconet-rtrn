-- A room two stays share (Protopia, 28 Nov 2026: two people on work exchange in one private room, one leaving earlier).
--
-- 20270112000000 made a stay and its bed follow each other, one stay per bed. Several stays can point at the same room
-- booking (the room is booked for 2), and then:
--   1. one of them moved to Not coming cancelled the room for everyone;
--   2. one Departed early shortened the room for everyone;
--   3. the room moved or cancelled in Bookings reached only one of the stays;
--   4. a stay Departed on a past day logged "now end today".
--
-- Now:
--   · A stay that lets its bed go (Not coming, Declined, a new room at Confirm) cancels the room only when no other open
--     stay has it; otherwise the room stays booked for one fewer, with a line in the stay's log.
--   · Departed early shortens the room only to the last day another open stay still needs.
--   · Bookings → stays reaches every open stay on the room. A stay alone on its room follows as before; a shared one
--     moves the ends it had in common with the room and keeps its own (a warning if the room no longer covers it).
--   · stay_decline leaves the room to the stay's own trigger (no double count); stay_confirm hands a shared room back
--     the same way. Safe to run again.

-- ── Let a stay's bed go, room shared or not ───────────────────────────────────
create or replace function private.stay_let_bed_go(p_booking uuid, p_stay uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
begin
  if p_booking is null then return; end if;
  if exists (select 1 from public.stays where booking_id = p_booking and id <> p_stay and stage not in ('left', 'not_coming')) then
    if exists (select 1 from public.bookings where id = p_booking and status in ('pending', 'confirmed')) then
      insert into public.stay_events (stay_id, by, kind, body, data)
      values (p_stay, (select auth.uid()), 'changed', 'Shares its room: the room stays booked for the others',
              jsonb_build_object('booking_id', p_booking));
      begin
        -- One fewer in the room. Only someone who manages the room may change it (bookings_guard): else it stays as is
        update public.bookings set guests = greatest(guests - 1, 1) where id = p_booking;
      exception when others then null;
      end;
    end if;
  else
    update public.bookings set status = 'cancelled' where id = p_booking and status in ('pending', 'confirmed');
  end if;
end $$;
revoke all on function private.stay_let_bed_go(uuid, uuid) from public, anon, authenticated;

-- ── Bookings → stays ──────────────────────────────────────────────────────────
create or replace function private.stays_follow_booking()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare
  v_stay public.stays;
  v_today date := private.community_today();
  v_in date := private.booking_day(new.starts_at);
  v_out date := private.booking_day(new.ends_at);
  v_old_in date;
  v_old_out date;
  v_shared boolean;
  v_sin date;
  v_sout date;
begin
  if not exists (select 1 from public.stays where booking_id = new.id) then
    -- Only with the tiers on does a room confirmed straight in Bookings make a stay
    if private.tiers_on() then perform private.stay_from_booking(new.id); end if;
    return null;
  end if;
  if tg_op <> 'UPDATE' then return null; end if;
  v_old_in := private.booking_day(old.starts_at);
  v_old_out := private.booking_day(old.ends_at);
  v_shared := (select count(*) from public.stays where booking_id = new.id and stage not in ('left', 'not_coming')) > 1;

  for v_stay in
    select * from public.stays where booking_id = new.id and stage not in ('left', 'not_coming') order by created_at
  loop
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
               or new.item_id is distinct from old.item_id) then
      if v_shared then
        -- A shared room: the ends this stay had in common with the room move with it; its own ends stay inside it
        v_sin := case when v_stay.check_in = v_old_in then v_in else greatest(v_stay.check_in, v_in) end;
        v_sout := case when v_stay.check_out = v_old_out then v_out else least(v_stay.check_out, v_out) end;
        if v_sin >= v_sout then
          insert into public.stay_events (stay_id, by, kind, body, data)
          values (v_stay.id, (select auth.uid()), 'warning',
                  'The shared room moved in Bookings and no longer covers this stay: pick a room for it again',
                  jsonb_build_object('booking_id', new.id));
          continue;
        end if;
      else
        v_sin := v_in;
        v_sout := v_out;
      end if;
      if v_sin is distinct from v_stay.check_in or v_sout is distinct from v_stay.check_out or new.item_id is distinct from v_stay.item_id then
        update public.stays set check_in = v_sin, check_out = v_sout, item_id = new.item_id where id = v_stay.id;
        insert into public.stay_events (stay_id, by, kind, body, data)
        values (v_stay.id, (select auth.uid()), 'changed', 'Room or dates changed in Bookings: the stay follows its bed',
                jsonb_build_object('booking_id', new.id, 'from', jsonb_build_object('check_in', v_stay.check_in, 'check_out', v_stay.check_out, 'item_id', v_stay.item_id),
                                   'to', jsonb_build_object('check_in', v_sin, 'check_out', v_sout, 'item_id', new.item_id)));
      end if;
    end if;
  end loop;
  return null;
end $$;
revoke all on function private.stays_follow_booking() from public, anon, authenticated;

-- ── Stay → bed ────────────────────────────────────────────────────────────────
create or replace function private.stays_free_bed()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare
  v_until date;
  v_day text;
begin
  if new.booking_id is null or new.stage is not distinct from old.stage then return null; end if;
  if new.stage = 'not_coming' then
    perform private.stay_let_bed_go(new.booking_id, new.id);
  elsif new.stage = 'left' and new.check_out < old.check_out then
    -- The room ends on the last day anyone still in it needs
    select greatest(new.check_out, max(check_out)) into v_until
      from public.stays where booking_id = new.booking_id and id <> new.id and stage not in ('left', 'not_coming');
    v_until := coalesce(v_until, new.check_out);
    v_day := to_char(new.check_out, 'FMDD Mon');
    insert into public.stay_events (stay_id, by, kind, body, data)
    values (new.id, (select auth.uid()), 'changed',
            case when v_until > new.check_out then 'Departed early: the stay now ends on ' || v_day || '; the room stays booked for the others'
                 else 'Departed early: the stay and its bed now end on ' || v_day end,
            jsonb_build_object('was_check_out', old.check_out, 'check_out', new.check_out));
    begin
      update public.bookings set ends_at = (v_until::timestamp at time zone 'UTC')
       where id = new.booking_id and status in ('pending', 'confirmed')
         and ends_at > (v_until::timestamp at time zone 'UTC')
         and starts_at < (v_until::timestamp at time zone 'UTC');
    exception when others then
      -- Someone who may not change the bed (the daily job, a lead): the stay still moves; the team shortens the bed
      insert into public.stay_events (stay_id, kind, body)
      values (new.id, 'warning', 'Departed early, but the bed couldn''t be shortened: free it in Bookings');
    end;
  end if;
  return null;
end $$;
revoke all on function private.stays_free_bed() from public, anon, authenticated;

-- ── Confirm and Decline hand a shared room back the same way ──────────────────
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
    -- A room another stay shares stays booked for them
    perform private.stay_let_bed_go(v_booking, p_stay);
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

-- Decline: not coming, the reason kept for the team. Not coming lets the room go (stays_free_bed), shared or not
create or replace function public.stay_decline(p_stay uuid, p_reason text default null)
 returns public.stays language plpgsql security definer set search_path to ''
as $$
declare v public.stays;
begin
  if not (select private.stays_admin()) then
    raise exception 'Only an admin can decline a stay' using errcode = '42501';
  end if;
  update public.stays set stage = 'not_coming', closed_as = 'declined', closed_at = now(),
    decided_by = (select auth.uid()), decided_at = now(), hold_until = null
   where id = p_stay returning * into v;
  if v.id is null then raise exception 'No such stay' using errcode = 'P0002'; end if;
  insert into public.stay_events (stay_id, by, kind, body) values (p_stay, (select auth.uid()), 'declined', left(p_reason, 2000));
  return v;
end $$;

revoke all on function public.stay_confirm(uuid, numeric, numeric, int, text, text, text), public.stay_decline(uuid, text) from public, anon;
grant execute on function public.stay_confirm(uuid, numeric, numeric, int, text, text, text), public.stay_decline(uuid, text) to authenticated;
