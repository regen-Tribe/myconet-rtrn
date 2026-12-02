-- Stays, part 4 (Finish booking): who becomes a member. Sonia, 28 Nov: "a member is someone whose deposit is checked
-- and who has an account; without one they stay a guest". When an admin checks a stay's deposit, everyone on the
-- stay who has a Protopia Portal account (a confirmed email: a placeholder has none) and is an explorer or joining
-- member becomes a member. Someone who makes their account later is promoted then (stays_promote, server only).
-- Nobody is ever moved down, and leads, advisors and admins keep their role.

create or replace function private.stays_make_members(p_stay uuid)
 returns int language plpgsql security definer set search_path to ''
as $$
declare v_n int;
begin
  update public.user_profiles up set role = 'member'
   where up.role in ('explorer', 'joining')
     and up.id in (select p.profile_id from public.stay_people p where p.stay_id = p_stay and p.profile_id is not null)
     and exists (select 1 from auth.users u where u.id = up.id and u.email_confirmed_at is not null);
  get diagnostics v_n = row_count;
  if v_n > 0 then
    insert into public.stay_events (stay_id, kind, body, data)
    values (p_stay, 'changed', 'Became members: deposit checked', jsonb_build_object('members', v_n));
  end if;
  return v_n;
end $$;
revoke all on function private.stays_make_members(uuid) from public, anon, authenticated;

-- Checked: as before (part 1), and now the deposit makes members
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
  if v.stage in ('deposit_paid', 'fully_paid', 'arriving', 'on_site') then
    perform private.stays_make_members(v.id);
  end if;
  return v;
end $$;

-- A guest just made their account on the private link: a member if one of their stays has its deposit checked.
-- The server only (service role), after checking the link.
create or replace function public.stays_promote(p_profile uuid)
 returns text language plpgsql security definer set search_path to ''
as $$
declare v_stay uuid;
begin
  select p.stay_id into v_stay from public.stay_people p join public.stays s on s.id = p.stay_id
   where p.profile_id = p_profile and s.stage in ('deposit_paid', 'fully_paid', 'arriving', 'on_site')
   order by s.check_in desc nulls last limit 1;
  if v_stay is not null then perform private.stays_make_members(v_stay); end if;
  return (select role from public.user_profiles where id = p_profile);
end $$;
revoke all on function public.stays_promote(uuid) from public, anon, authenticated;
grant execute on function public.stays_promote(uuid) to service_role;
