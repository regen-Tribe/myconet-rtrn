-- Stays: one list of statuses from the Miro board's CRM sketch (Sonia, 28 Nov). Only one new value in the database:
-- 'lead', someone added by hand (a DM, a conversation) with no request yet. The other statuses are the stages that
-- were there, with new words on screen (m20-stays/lib/stages.ts): Applied (new), In review (talking), Call booked,
-- Approved (confirmed), Waitlist (waiting_list), Declined / Cancelled (not_coming), Deposit paid, Fully paid,
-- Ready to arrive (arriving), Staying (on_site), Departed (left).
alter table public.stays drop constraint if exists stays_stage_check;
alter table public.stays add constraint stays_stage_check check (stage in (
  'lead', 'new', 'talking', 'call_booked', 'confirmed', 'deposit_paid', 'fully_paid',
  'arriving', 'on_site', 'left', 'not_coming', 'waiting_list'));

-- The hospitality lead may move a stay between Lead, Applied, In review and Call booked (as before, plus Lead)
create or replace function private.stays_guard()
 returns trigger language plpgsql set search_path to ''
as $$
declare
  v_row public.stays;
  v_early constant text[] := array['lead', 'new', 'talking', 'call_booked'];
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
