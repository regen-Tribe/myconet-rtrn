-- A signature on the stay agreement (Sonia, 29 Nov 2026: "add a signature box for contract agreements in the booking
-- wizard so we have members sign in the portal"). Finish booking's "I agree" now comes with the guest's full name typed
-- and their signature drawn with a finger or a mouse. The drawing is a small PNG in a private bucket the team reads by
-- signed link (like stay-payments and stay-photos); uploads only through the server (the service role), never from a
-- browser. The name and the time sit on the stay next to agreed_at and agreements_version.
-- Safe to run again.

alter table public.stays add column if not exists signed_name text check (length(signed_name) <= 200);
alter table public.stays add column if not exists signature_path text check (length(signature_path) <= 300);
comment on column public.stays.signed_name is 'The full name the booker typed when signing the agreements (Finish booking)';
comment on column public.stays.signature_path is 'Their drawn signature in the private stay-signatures bucket; the team reads it by signed link';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stay-signatures', 'stay-signatures', false, 262144, array['image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Admins and the hospitality lead read them (private.stays_host(), as for payment screenshots); nobody else, and no
-- policy for insert, update or delete: only the server writes here
drop policy if exists "stay signatures: the team reads" on storage.objects;
create policy "stay signatures: the team reads" on storage.objects for select to authenticated
  using (bucket_id = 'stay-signatures' and (select private.stays_host()));
