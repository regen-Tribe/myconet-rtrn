-- Stays: what kind of stay it is and the volunteer's role, for the team (Sonia, 28 Nov: "let's try to match the files
-- the team is already using": its sheet's "guest type or event" column and the Contributions tab's role).
-- The type is worked out from the nights and the hours (m20-stays/lib/guest-type.ts); the team may set it here instead.
-- Team-only like the next step: the stay_staff policy already lets admins and hospitality leads in, nobody else.
alter table public.stay_staff add column if not exists guest_type text
  check (guest_type in ('guest', 'digital_nomad', 'volunteer', 'apprentice', 'event'));
alter table public.stay_staff add column if not exists role text check (length(role) <= 120);
comment on column public.stay_staff.guest_type is 'Set by the team; null = worked out from nights and hours';
comment on column public.stay_staff.role is 'A volunteer''s role (Contributions), set by the team';
