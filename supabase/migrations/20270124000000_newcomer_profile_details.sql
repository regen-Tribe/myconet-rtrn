-- Decision #71 in the database (2026-11-23, Sonia; written 7 Dec 2026). Anyone can make an account, so "signed in"
-- is not "trusted": before a steward accepts someone (joining member), they see the public card and what people
-- offer, nothing more. The screens have behaved this way since v4.124.0; this makes the database follow.
-- Replaces the 24 Nov draft `newcomer_access`, which never shipped; its governance (#74), calendar (#72) and
-- circle-join (#77) parts are not in this one.
--
--   * City, country and kinds of people (user_types) leave the column grant on user_profiles: signed-in people read
--     every other column, and these three through public.profile_details(), which answers about yourself, joining
--     members and up, and, while the community uses the eyes per section (section_visibility), whoever the person's
--     About eye allows (as profile_sections() already does).
--   * With the eyes off: bios and requests from joining (and your own); what people offer is readable by everyone,
--     visitors too; profile_sections() follows the same rules. With the eyes on, nothing changes there: those rules
--     come from each person's eyes (20270111000000_profile_visibility.sql), where "members" already starts at joining.
--
-- Catch: `select('*')` on user_profiles no longer works for signed-in people (core names its columns everywhere,
-- web/src/core/lib/public-profile.ts). A column a community adds to user_profiles is granted by this migration if it
-- exists when it runs; one added later needs its own `grant select (<column>) on public.user_profiles to authenticated`.
-- Safe to run again.

-- ── Joining member and up, in one place ──────────────────────────────────────────────────────────────────────────
create or replace function private.is_joining_or_above()
 returns boolean language sql stable security definer set search_path to ''
as $$
  select coalesce((select private.my_role()) in ('joining', 'member', 'circle_lead', 'project_lead', 'advisor', 'admin'), false)
$$;
revoke all on function private.is_joining_or_above() from public;
grant execute on function private.is_joining_or_above() to anon, authenticated;

-- ── Three columns leave the signed-in grant ──────────────────────────────────────────────────────────────────────
-- Column grants, as for visitors (20261115000100_public_profiles.sql): row policies filter rows, they can't hide a
-- column. Every other column there is now, core's and the community's own, stays readable.
revoke select on public.user_profiles from authenticated;
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into v_cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'user_profiles'
     and column_name not in ('city', 'country', 'user_types');
  execute format('grant select (%s) on public.user_profiles to authenticated', v_cols);
end $$;
revoke select (city, country, user_types) on public.user_profiles from authenticated;

-- Each person's city, country and kinds of people, for the people the reader may see them of; the rest are left out.
create or replace function public.profile_details(p_ids uuid[])
 returns table (id uuid, city text, country text, user_types text[])
 language plpgsql stable security definer set search_path to ''
as $$
#variable_conflict use_column
declare
  v_me uuid := (select auth.uid());
  v_on boolean := private.pv_on();
  v_viewer text := private.pv_viewer();
  v_joining boolean := private.is_joining_or_above();
begin
  if v_me is null then return; end if;
  return query
  select p.id, p.city, p.country, p.user_types
    from public.user_profiles p
   where p.id = any (p_ids)
     and (p.id = v_me
          or case when v_on then private.pv_allows(p.id, 'about', v_viewer) else v_joining end);
end $$;
revoke all on function public.profile_details(uuid[]) from public, anon;
grant execute on function public.profile_details(uuid[]) to authenticated;

-- ── With the eyes off: bios and requests from joining, offers for everyone ───────────────────────────────────────
drop policy if exists "signed-in users read bios" on public.user_bio;
create policy "signed-in users read bios" on public.user_bio
  for select to authenticated
  using (user_id = (select auth.uid()) or (not (select private.pv_on()) and (select private.is_joining_or_above())));

drop policy if exists "people read requests as their owner chose" on public.user_requests;
create policy "people read requests as their owner chose" on public.user_requests
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or case when (select private.pv_on()) then private.pv_allows(user_id, 'offers', (select private.pv_viewer()))
            else coalesce((select private.is_joining_or_above()), false) end
  );

drop policy if exists "people read offers as their owner chose" on public.user_offers;
create policy "people read offers as their owner chose" on public.user_offers
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or case when (select private.pv_on()) then private.pv_allows(user_id, 'offers', (select private.pv_viewer()))
            else true end
  );

-- Each person's profile as the reader may see it (20270111000000_profile_visibility.sql); with the eyes off, what
-- #71 opens at joining now asks for joining, and offers count as shown to everyone. With the eyes on: unchanged.
create or replace function public.profile_sections(p_ids uuid[] default null)
 returns table (
   id uuid, shown text[],
   headline text, public_bio text, city text, country text, user_types text[],
   website_url text, instagram text, linkedin text, twitter text,
   values_principles text, what_creating text, skills text[], interests text[],
   personality_details jsonb, archetypes jsonb, goals text, places_traveling jsonb
 )
 language plpgsql stable security definer set search_path to ''
as $$
#variable_conflict use_column
declare
  v_on boolean := private.pv_on();
  v_viewer text := private.pv_viewer();
  v_joining boolean := private.is_joining_or_above();
  v_me uuid := (select auth.uid());
begin
  return query
  with people as (
    select p.*, b.values_principles as b_values, b.what_creating as b_creating, b.skills as b_skills, b.interests as b_interests,
           b.personality_details as b_personality, b.archetypes as b_archetypes, b.goals as b_goals, b.places_traveling as b_travel
      from public.user_profiles p
      left join public.user_bio b on b.user_id = p.id
     where p_ids is null or p.id = any (p_ids)
  ),
  allowed as (
    select pe.*,
           case when v_on then private.pv_allows(pe.id, 'about', v_viewer) else true end as s_about,
           case when v_on then private.pv_allows(pe.id, 'skills', v_viewer) else (v_joining or pe.id = v_me) end as s_skills,
           case when v_on then private.pv_allows(pe.id, 'personality', v_viewer) else (v_joining or pe.id = v_me) end as s_personality,
           case when v_on then private.pv_allows(pe.id, 'growth', v_viewer) else (v_joining or pe.id = v_me) end as s_growth,
           case when v_on then private.pv_allows(pe.id, 'travel', v_viewer) else (v_joining or pe.id = v_me) end as s_travel,
           case when v_on then private.pv_allows(pe.id, 'links', v_viewer) else true end as s_links,
           case when v_on then private.pv_allows(pe.id, 'offers', v_viewer) else true end as s_offers
      from people pe
  )
  select a.id,
         array_remove(array[
           case when a.s_about then 'about' end, case when a.s_skills then 'skills' end,
           case when a.s_offers then 'offers' end, case when a.s_personality then 'personality' end,
           case when a.s_growth then 'growth' end, case when a.s_travel then 'travel' end,
           case when a.s_links then 'links' end], null),
         case when a.s_about then a.headline end,
         case when a.s_about then a.public_bio end,
         case when a.s_about and (v_on or v_joining or a.id = v_me) then a.city end,
         case when a.s_about and (v_on or v_joining or a.id = v_me) then a.country end,
         case when a.s_about and (v_on or v_joining or a.id = v_me) then a.user_types end,
         case when a.s_links then a.website_url end,
         case when a.s_links then a.instagram end,
         case when a.s_links then a.linkedin end,
         case when a.s_links then a.twitter end,
         case when a.s_about and (v_on or v_joining or a.id = v_me) then a.b_values end,
         case when a.s_about and (v_on or v_joining or a.id = v_me) then a.b_creating end,
         case when a.s_skills then a.b_skills end,
         case when a.s_skills then a.b_interests end,
         case when a.s_personality then a.b_personality end,
         case when a.s_personality then a.b_archetypes end,
         case when a.s_growth then a.b_goals end,
         case when a.s_travel then a.b_travel end
    from allowed a;
end $$;
revoke all on function public.profile_sections(uuid[]) from public;
grant execute on function public.profile_sections(uuid[]) to anon, authenticated;
