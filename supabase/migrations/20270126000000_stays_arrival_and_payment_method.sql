-- Arrivals the team confirms, and how a payment was paid (Sonia, 8 Dec 2026, reviewing the first real booking through
-- the portal, PROTO-4758: the guest arrived on 4 Dec and was still Ready to arrive on 8 Dec, because nobody tapped
-- Arrived; a balance recorded by hand didn't say how it was paid).
--
--   · stays.arrived_at / arrived_by: when, and by whom, the team confirmed the arrival. The daily job moves a booked
--     stay to On site on its arrival day without confirming it (the screens say "Arrived?" until someone does).
--     A move to On site made by a signed-in person confirms it (Arrived on Bookings, dragging a booking); a move back
--     from On site to an earlier status ("Not arrived yet", Undo) clears it. Stays already On site or Departed count
--     as confirmed (when their status last changed).
--   · public.stay_arrived(stay): admins confirm an arrival, from a booked stay whose arrival day has come, or from
--     an On site stay the job moved. One function for the screens and the agent. Logged.
--   · stay_payments.method: Wise, cash, card, bank transfer or other. Set when an admin records a payment by hand;
--     empty for older payments and the guest's "I paid" (the stay's own Wise link says how).
-- Safe to run again.

-- ── Arrival ───────────────────────────────────────────────────────────────────
alter table public.stays add column if not exists arrived_at timestamptz;
alter table public.stays add column if not exists arrived_by uuid references public.user_profiles(id) on delete set null;

-- Stays already here, or gone, were moved there by the team: confirmed when their status last changed
update public.stays set arrived_at = stage_changed_at
 where stage in ('on_site', 'left') and arrived_at is null;

-- Runs before stays_guard (triggers fire by name), so the guard sees the whole row
create or replace function private.stays_arrival()
 returns trigger language plpgsql set search_path to ''
as $$
begin
  if new.stage = 'on_site' and old.stage is distinct from 'on_site' then
    -- A person moved it here (a signed-in session, even inside a function they called): that's the confirmation.
    -- The daily job (the service role, no session) leaves it to the team
    if new.arrived_at is null and (select auth.uid()) is not null then
      new.arrived_at := now();
      new.arrived_by := (select auth.uid());
    end if;
  elsif new.stage not in ('on_site', 'left') and old.stage in ('on_site', 'left') then
    -- Back to before the arrival ("Not arrived yet", Undo): not arrived after all
    new.arrived_at := null;
    new.arrived_by := null;
  end if;
  return new;
end $$;
drop trigger if exists stays_arrival on public.stays;
create trigger stays_arrival before update on public.stays
  for each row execute function private.stays_arrival();

-- An admin confirms the arrival: a booked stay whose arrival day has come moves to On site; an On site stay the daily
-- job moved gets its confirmation. Anything else is refused, with the reason
create or replace function public.stay_arrived(p_stay uuid)
 returns public.stays language plpgsql security definer set search_path to ''
as $$
declare v public.stays;
begin
  if not (select private.stays_admin()) then
    raise exception 'Only an admin can confirm an arrival' using errcode = '42501';
  end if;
  select * into v from public.stays where id = p_stay for update;
  if v.id is null then raise exception 'No such stay' using errcode = 'P0002'; end if;
  if v.stage = 'on_site' and v.arrived_at is not null then return v; end if;
  if v.stage not in ('confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site') then
    raise exception 'A stay that is % can''t arrive', v.stage using errcode = '22023';
  end if;
  if v.check_in is null or v.check_in > private.community_today() then
    raise exception 'This stay starts on %: confirm the arrival on the day', v.check_in using errcode = '22023';
  end if;
  update public.stays set stage = 'on_site', arrived_at = now(), arrived_by = (select auth.uid())
   where id = p_stay returning * into v;
  insert into public.stay_events (stay_id, by, kind, body)
  values (p_stay, (select auth.uid()), 'changed', 'Arrival confirmed');
  return v;
end $$;
revoke all on function public.stay_arrived(uuid) from public, anon;
grant execute on function public.stay_arrived(uuid) to authenticated;

-- ── How a payment was paid ────────────────────────────────────────────────────
alter table public.stay_payments add column if not exists method text;
do $$ begin
  alter table public.stay_payments add constraint stay_payments_method_check
    check (method is null or method in ('wise', 'cash', 'card', 'bank', 'other'));
exception when duplicate_object then null; end $$;
