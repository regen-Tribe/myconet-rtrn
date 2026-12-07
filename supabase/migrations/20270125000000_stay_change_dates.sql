-- An admin changes a booked stay's dates (Protopia, 7 Dec 2026: a guest left early, another wants to stay longer).
--
-- Until now a stay's dates could change only before it was paid ("Change room or dates", then Confirm again). After
-- that, the only way was to move the room in Bookings. Now:
--   · public.stay_change_dates(stay, arrives, leaves): admins, for a stay from Approved to On site. The stay takes the
--     new dates and its room booking moves with it, in one go. A room already booked on those nights refuses it
--     (23P01, the bookings' own no-overlap rule). A room the stay shares with others is stretched or shortened to
--     cover everyone still in it; the others keep their own dates. The change goes in the stay's log.
--   · Someone on site whose new leaving day is already past moves to Departed, as the daily job would.
--   · private.stays_follow_booking skips the room booking the function is moving (myconet.stay_moves_bed, set for the
--     transaction: the trigger is deferred to commit), so a shared room's other stays don't follow it.
-- The total doesn't change: the team changes it in Deal and payment if it should. No email to the guest.
-- Safe to run again.

-- ── Bookings → stays, minus the room a stay is moving ─────────────────────────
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
  -- stay_change_dates is moving this room for one of its stays: the stays are already where they should be
  if current_setting('myconet.stay_moves_bed', true) = new.id::text then return null; end if;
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

-- ── A booked stay's new dates, and its room with them ─────────────────────────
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

  update public.stays set check_in = p_check_in, check_out = p_check_out where id = p_stay;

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
