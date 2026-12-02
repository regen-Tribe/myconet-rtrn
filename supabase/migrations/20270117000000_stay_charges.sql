-- Extra charges on a stay: food, laundry, other (Sonia, 29 Nov 2026: "we need a way to track food payments if they are
-- not included in price"). Until now only the free-text deal note could say it.
--
-- The smallest shape: a charge is what the guest owes on top of the stay's total (a kind, an amount, a note); it isn't
-- paid by itself. Money that comes in is a stay payment as before (the guest's "I paid", Wise, or an admin's "Record
-- and check"), checked by an admin as before, and counts against the stay's total plus its charges: that's "Still to
-- pay". Deposit paid / Fully paid still follow the stay's own total (stay_payment_check is unchanged), so a food
-- charge never moves a stay back.
--
-- The team reads them (admins and the hospitality lead, as payments); admins add and remove them, as payments. Every
-- add and removal goes into the stay's log. No personal data. Safe to run again.

create table if not exists public.stay_charges (
  id          uuid primary key default gen_random_uuid(),
  stay_id     uuid not null references public.stays(id) on delete cascade,
  kind        text not null check (kind in ('food', 'laundry', 'other')),
  amount      numeric(10,2) not null check (amount > 0),
  currency    text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  note        text check (length(note) <= 300),
  created_by  uuid references public.user_profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists stay_charges_stay_idx on public.stay_charges (stay_id);
comment on table public.stay_charges is 'Extra charges on a stay (food, laundry, other), counted in Still to pay; paid through stay_payments';

alter table public.stay_charges enable row level security;
revoke all on public.stay_charges from anon;
grant select, insert, update, delete on public.stay_charges to authenticated;

drop policy if exists "stay charges: the team reads" on public.stay_charges;
create policy "stay charges: the team reads" on public.stay_charges for select to authenticated
  using ((select private.stays_host()));
drop policy if exists "stay charges: admins write" on public.stay_charges;
create policy "stay charges: admins write" on public.stay_charges for all to authenticated
  using ((select private.stays_admin())) with check ((select private.stays_admin()));

-- The stay's log: "Charge added: food $140 (a week)" / "Charge removed: …"
create or replace function private.stay_charges_log()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare v public.stay_charges;
begin
  if tg_op = 'DELETE' then v := old; else v := new; end if;
  -- A stay being deleted takes its charges with it: nothing to log on a stay that's gone
  if not exists (select 1 from public.stays where id = v.stay_id) then return null; end if;
  insert into public.stay_events (stay_id, by, kind, body, data)
  values (v.stay_id, (select auth.uid()), 'deal',
          case when tg_op = 'DELETE' then 'Charge removed: ' else 'Charge added: ' end
            || v.kind || ' ' || v.currency || ' ' || v.amount || coalesce(' (' || v.note || ')', ''),
          jsonb_build_object('charge', v.id, 'kind', v.kind, 'amount', v.amount, 'currency', v.currency, 'removed', tg_op = 'DELETE'));
  return null;
end $$;
revoke all on function private.stay_charges_log() from public, anon, authenticated;

drop trigger if exists stay_charges_log on public.stay_charges;
create trigger stay_charges_log after insert or delete on public.stay_charges
  for each row execute function private.stay_charges_log();
