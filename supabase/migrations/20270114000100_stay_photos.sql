-- A photo of the person booking, on "Tell us about yourself" (Sonia, 28 Nov 2026: "also on the same slide add an
-- option to add a photo"). Optional. Without an account it stays private with the stay: a private bucket the team reads
-- by signed link (like stay-payments); uploads only through the server (the service role), never from a browser.
-- When the guest makes their account and has no profile photo yet, the server copies it to their avatar, and from then
-- on it follows the profile's rules ("the photo goes with the name", #243 / member tiers).
-- Safe to run again.

alter table public.stay_people add column if not exists photo_path text check (length(photo_path) <= 300);
comment on column public.stay_people.photo_path is 'Their photo in the private stay-photos bucket (booking, step 7); the team reads it by signed link';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stay-photos', 'stay-photos', false, 2097152, array['image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Admins and the hospitality lead read them (private.stays_host(), as for payment screenshots); nobody else, and no
-- policy for insert, update or delete: only the server writes here
drop policy if exists "stay photos: the team reads" on storage.objects;
create policy "stay photos: the team reads" on storage.objects for select to authenticated
  using (bucket_id = 'stay-photos' and (select private.stays_host()));
