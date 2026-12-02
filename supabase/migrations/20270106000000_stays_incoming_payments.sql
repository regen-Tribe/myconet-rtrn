-- Stays, step 7: what Wise says came in. A small Google script in a payments-only Gmail account reads Wise's "you
-- received" emails and posts the facts to /api/stays/payments/incoming (web/src/modules/m20-stays/payments-reader/).
-- Each email is one row here, kept once (by its Gmail message id). A row whose reference names a stay (STAY-4821)
-- is matched: the stay gets a payment with source 'wise-email' (or its guest's "I paid" gets what Wise saw). Nothing
-- is ever marked checked here: an admin's Checked decides. A row with no stay waits as "money with no stay found"
-- until an admin matches it to a stay or sets it aside.
--
-- Who reads: admins and the hospitality lead (the sender's name is personal data). Writes: the server; admins match
-- or set aside. Kept 12 months.

create table if not exists public.stay_incoming_payments (
  id            uuid primary key default gen_random_uuid(),
  -- Gmail's id for the email: the same email is never counted twice
  message_id    text not null unique check (length(message_id) between 1 and 200),
  received_at   timestamptz,
  amount        numeric(12,2) check (amount >= 0),
  currency      text check (currency ~ '^[A-Z]{3}$'),
  sender        text check (length(sender) <= 200),
  -- The reference the payer typed, as Wise reported it
  reference     text check (length(reference) <= 200),
  subject       text check (length(subject) <= 300),
  stay_id       uuid references public.stays(id) on delete set null,
  payment_id    uuid references public.stay_payments(id) on delete set null,
  matched_by    uuid references public.user_profiles(id) on delete set null,
  set_aside_at  timestamptz,
  set_aside_by  uuid references public.user_profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists stay_incoming_payments_open_idx on public.stay_incoming_payments (created_at) where stay_id is null and set_aside_at is null;

alter table public.stay_incoming_payments enable row level security;
revoke all on public.stay_incoming_payments from anon;
grant select, update, delete on public.stay_incoming_payments to authenticated;

drop policy if exists "incoming payments: the team reads" on public.stay_incoming_payments;
create policy "incoming payments: the team reads" on public.stay_incoming_payments for select to authenticated
  using ((select private.stays_host()));
-- Matching goes through the server (it writes the stay's payment too); an admin may set one aside here
drop policy if exists "incoming payments: admins set aside" on public.stay_incoming_payments;
create policy "incoming payments: admins set aside" on public.stay_incoming_payments for update to authenticated
  using ((select private.stays_admin())) with check ((select private.stays_admin()));
drop policy if exists "incoming payments: admins delete" on public.stay_incoming_payments;
create policy "incoming payments: admins delete" on public.stay_incoming_payments for delete to authenticated
  using ((select private.stays_admin()));

-- From a browser, an admin may only set a row aside (or bring it back): the facts Wise reported never change
create or replace function private.stay_incoming_guard()
 returns trigger language plpgsql set search_path to ''
as $$
declare v_row public.stay_incoming_payments;
begin
  if current_user in ('authenticated', 'anon') then
    v_row := new;
    v_row.set_aside_at := old.set_aside_at;
    v_row.set_aside_by := old.set_aside_by;
    if v_row is distinct from old then
      raise exception 'Only the server matches a payment to a stay' using errcode = '42501';
    end if;
    new.set_aside_by := case when new.set_aside_at is null then null else (select auth.uid()) end;
  end if;
  return new;
end $$;
drop trigger if exists stay_incoming_guard on public.stay_incoming_payments;
create trigger stay_incoming_guard before update on public.stay_incoming_payments
  for each row execute function private.stay_incoming_guard();

-- Forget what is due: as before (part 1), and Wise's emails after 12 months
create or replace function private.stays_forget()
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare v_stays int; v_contacts int; v_emergency int; v_incoming int;
begin
  delete from public.stay_contacts where purge_after is not null and purge_after <= current_date;
  get diagnostics v_contacts = row_count;
  delete from public.stay_emergency where purge_after is not null and purge_after <= current_date;
  get diagnostics v_emergency = row_count;
  delete from public.stays where purge_after is not null and purge_after <= current_date;
  get diagnostics v_stays = row_count;
  delete from public.stay_request_log where at < now() - interval '30 days';
  delete from public.stay_incoming_payments where created_at < now() - interval '12 months';
  get diagnostics v_incoming = row_count;
  return jsonb_build_object('stays', v_stays, 'contacts', v_contacts, 'emergency', v_emergency, 'incoming', v_incoming);
end $$;
revoke all on function private.stays_forget() from public, anon, authenticated;

comment on table public.stay_incoming_payments is 'What Wise emailed that came in (step 7). Matched to a stay by reference, never checked here. Admins and the hospitality lead read; kept 12 months';
