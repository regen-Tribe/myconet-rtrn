-- Who sees each part of a profile (Sonia, 28 Nov 2026; Protopia first). Each person gives every section of their
-- profile one of four levels, with an eye on Edit profile:
--
--   anyone     also people who aren't signed in
--   members    everyone in the community: people who have joined (the extended community) and people on site
--   on_site    only people staying here while you are, and only while you both are
--   only_me    nobody else (the team doesn't get around it either, as with Growth's "only me" before)
--
-- Sections: about (headline, city, who you are, what you're up to, values, creating) · skills (and interests) ·
-- offers (and requests) · personality (and signs) · growth (goals, fears, healing; at most members) · travel ·
-- links. "You and <community>" isn't one: it stays the person's and the team's (20270103000000_profile_questions.sql).
-- The name and photo are the floor: they show wherever the person's name does, as before.
--
-- While the person's "Show me to other members" is off (user_profiles.show_to_members, with joining at once), nothing
-- goes beyond people on site: members and anyone count as on_site (member tiers, update 3). The team (admins and the
-- hospitality lead, private.tiers_team / stays_host) sees members and on_site sections, never only_me.
--
-- Who is a member or on site comes from member tiers (20270108000000_member_tiers.sql: private.tier_of,
-- private.on_site_now) when it is there and on; without it, people who have joined are members and nobody is on site.
--
-- Enforced here, not only on the screens: offers, requests and Growth by row policies; the bio's sections (one row
-- holds several) through public.profile_sections(), the only way to read someone else's bio while this is on; and a
-- visitor reads a profile row only when the person shares something with Anyone.
-- Nothing changes for a community that doesn't turn it on: community_settings.section_visibility is off by default,
-- and every rule below then reads as before. Safe to run again.

-- ── The community's switch ────────────────────────────────────────────────────
alter table public.community_settings add column if not exists section_visibility boolean not null default false;
comment on column public.community_settings.section_visibility is
  'On: each person chooses who sees each section of their profile (public.profile_visibility). Only admins change it.';

create or replace function private.pv_on()
 returns boolean language sql stable security definer set search_path to ''
as $$ select coalesce((select s.section_visibility from public.community_settings s limit 1), false) $$;
revoke all on function private.pv_on() from public;
grant execute on function private.pv_on() to anon, authenticated;

-- ── Each person's choices ─────────────────────────────────────────────────────
create table if not exists public.profile_visibility (
  user_id     uuid primary key references public.user_profiles (id) on delete cascade,
  about       text not null default 'members' check (about       in ('anyone', 'members', 'on_site', 'only_me')),
  skills      text not null default 'members' check (skills      in ('anyone', 'members', 'on_site', 'only_me')),
  offers      text not null default 'members' check (offers      in ('anyone', 'members', 'on_site', 'only_me')),
  personality text not null default 'members' check (personality in ('anyone', 'members', 'on_site', 'only_me')),
  growth      text not null default 'only_me' check (growth      in ('members', 'on_site', 'only_me')),
  travel      text not null default 'members' check (travel      in ('anyone', 'members', 'on_site', 'only_me')),
  links       text not null default 'members' check (links       in ('anyone', 'members', 'on_site', 'only_me')),
  updated_at  timestamptz not null default now()
);
comment on table public.profile_visibility is
  'Who sees each section of a person''s profile: anyone · members · on_site (only while both are here) · only_me. Only the person reads and changes it; no row = the defaults.';

alter table public.profile_visibility enable row level security;
revoke all on public.profile_visibility from anon;
grant select, insert, update, delete on public.profile_visibility to authenticated;

drop policy if exists "people manage their own visibility" on public.profile_visibility;
create policy "people manage their own visibility" on public.profile_visibility
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function private.pv_touch()
 returns trigger language plpgsql set search_path to ''
as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists trg_profile_visibility_touch on public.profile_visibility;
create trigger trg_profile_visibility_touch before update on public.profile_visibility
  for each row execute function private.pv_touch();

-- ── Who the viewer is, and whether someone is on site ─────────────────────────
-- Member tiers' functions are called by name only when they exist, so this migration doesn't need theirs first.
create or replace function private.pv_tiers()
 returns boolean language plpgsql stable security definer set search_path to ''
as $$
declare v boolean;
begin
  if to_regprocedure('private.tiers_on()') is null or to_regprocedure('private.tier_of(uuid)') is null then return false; end if;
  execute 'select private.tiers_on()' into v;
  return coalesce(v, false);
end $$;
revoke all on function private.pv_tiers() from public, anon, authenticated;

-- What the person reading is: 'team' · 'on_site' · 'member' · 'none' (visitors, explorers, guests not yet here)
create or replace function private.pv_viewer()
 returns text language plpgsql stable security definer set search_path to ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_role text;
  v_tier text;
  v_team boolean;
begin
  if v_me is null then return 'none'; end if;
  select role into v_role from public.user_profiles where id = v_me;
  if private.pv_tiers() then
    execute 'select private.tiers_team()' into v_team;
    if coalesce(v_team, false) then return 'team'; end if;
    execute 'select private.tier_of($1)' into v_tier using v_me;
    return case v_tier when 'on_site' then 'on_site' when 'extended' then 'member' else 'none' end;
  end if;
  if v_role = 'admin' then return 'team'; end if;
  return case when v_role in ('joining', 'member', 'circle_lead', 'project_lead', 'advisor') then 'member' else 'none' end;
end $$;
revoke all on function private.pv_viewer() from public;
grant execute on function private.pv_viewer() to anon, authenticated;

create or replace function private.pv_on_site(p uuid)
 returns boolean language plpgsql stable security definer set search_path to ''
as $$
declare v boolean;
begin
  if p is null or not private.pv_tiers() then return false; end if;
  execute 'select exists (select 1 from private.on_site_now() o where o.profile_id = $1)' into v using p;
  return coalesce(v, false);
end $$;
revoke all on function private.pv_on_site(uuid) from public, anon, authenticated;

-- One section's level for a person, after the "Show me to other members" cap
create or replace function private.pv_level(p_owner uuid, p_section text)
 returns text language plpgsql stable security definer set search_path to ''
as $$
declare
  v text;
  v_shown boolean;
  v_join_at_once boolean;
begin
  select case p_section
           when 'about' then pv.about when 'skills' then pv.skills when 'offers' then pv.offers
           when 'personality' then pv.personality when 'growth' then pv.growth when 'travel' then pv.travel
           when 'links' then pv.links end
    into v from public.profile_visibility pv where pv.user_id = p_owner;
  -- No choice yet: members, except Growth. Someone who answered Growth before keeps their choice, never wider:
  -- anyone, everyone signed up and joining members and up → members; full members → on site with me (the narrower
  -- one; Sonia: "not sure"); only me → only me. Nothing answered → only me.
  if v is null and p_section = 'growth' then
    select case g.visibility when 'only_me' then 'only_me' when 'full_members' then 'on_site' else 'members' end
      into v from public.user_growth g where g.user_id = p_owner;
  end if;
  v := coalesce(v, case p_section when 'growth' then 'only_me' else 'members' end);
  select coalesce(s.join_at_once, false) into v_join_at_once from public.community_settings s limit 1;
  if coalesce(v_join_at_once, false) and v in ('anyone', 'members') then
    select coalesce(p.show_to_members, false) into v_shown from public.user_profiles p where p.id = p_owner;
    if not coalesce(v_shown, false) then v := 'on_site'; end if;
  end if;
  return v;
end $$;
revoke all on function private.pv_level(uuid, text) from public, anon, authenticated;

-- May someone (the viewer, as private.pv_viewer() says) see this person's section? Yourself always.
create or replace function private.pv_allows(p_owner uuid, p_section text, p_viewer text)
 returns boolean language plpgsql stable security definer set search_path to ''
as $$
declare v text;
begin
  if p_owner = (select auth.uid()) then return true; end if;
  v := private.pv_level(p_owner, p_section);
  return case v
    when 'anyone'  then true
    when 'members' then p_viewer in ('team', 'member', 'on_site')
    when 'on_site' then p_viewer = 'team' or (p_viewer = 'on_site' and private.pv_on_site(p_owner))
    else false
  end;
end $$;
revoke all on function private.pv_allows(uuid, text, text) from public;
grant execute on function private.pv_allows(uuid, text, text) to anon, authenticated;

-- ── Visitors and profile rows ─────────────────────────────────────────────────
-- Does this person share anything with Anyone (after the "Show me to other members" cap)? Then a visitor may read
-- their row (name, photo and the public columns); otherwise a visitor gets nothing of them, as member tiers says
-- (visitors see two numbers only). Signed-in people still read every row: the name is the floor.
create or replace function private.pv_public(p uuid)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from unnest(array['about', 'skills', 'offers', 'personality', 'travel', 'links']) s
                  where private.pv_level(p, s) = 'anyone')
$$;
revoke all on function private.pv_public(uuid) from public;
grant execute on function private.pv_public(uuid) to anon, authenticated;

drop policy if exists "Anyone can view profiles" on public.user_profiles;
drop policy if exists "signed-in people read profiles" on public.user_profiles;
drop policy if exists "visitors read profiles people share" on public.user_profiles;
create policy "signed-in people read profiles" on public.user_profiles
  for select to authenticated
  using (true);
-- Off: visitors read every row (their columns are limited by grants, 20261115000100_public_profiles.sql), as before
create policy "visitors read profiles people share" on public.user_profiles
  for select to anon
  using (not (select private.pv_on()) or private.pv_public(id));

-- ── Offers and requests ───────────────────────────────────────────────────────
-- Off: signed-in people read them, as before (visitors' reads come back empty instead of refused).
grant select on public.user_offers, public.user_requests to anon;

drop policy if exists "signed-in users read offers" on public.user_offers;
drop policy if exists "people read offers as their owner chose" on public.user_offers;
create policy "people read offers as their owner chose" on public.user_offers
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or case when (select private.pv_on()) then private.pv_allows(user_id, 'offers', (select private.pv_viewer()))
            else (select auth.uid()) is not null end
  );

drop policy if exists "signed-in users read requests" on public.user_requests;
drop policy if exists "people read requests as their owner chose" on public.user_requests;
create policy "people read requests as their owner chose" on public.user_requests
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or case when (select private.pv_on()) then private.pv_allows(user_id, 'offers', (select private.pv_viewer()))
            else (select auth.uid()) is not null end
  );

-- ── Growth ────────────────────────────────────────────────────────────────────
-- Off: the person's own five-level choice (20261115000200_growth_privacy.sql), exactly as before.
drop policy if exists "people the owner chose read growth" on public.user_growth;
create policy "people the owner chose read growth" on public.user_growth
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or case when (select private.pv_on()) then private.pv_allows(user_id, 'growth', (select private.pv_viewer()))
       else (
            visibility = 'anyone'
         or ((select auth.uid()) is not null and (
              visibility = 'explorers'
              or (visibility = 'joining' and coalesce((select private.my_role()) in ('joining', 'member', 'circle_lead', 'project_lead', 'advisor', 'admin'), false))
              or (visibility = 'full_members' and coalesce((select private.my_role()) in ('member', 'circle_lead', 'project_lead', 'advisor', 'admin'), false))))
       ) end
  );

-- ── Bios ──────────────────────────────────────────────────────────────────────
-- Off: signed-in people read every bio, as before. On: your own only; other people's through profile_sections().
drop policy if exists "signed-in users read bios" on public.user_bio;
create policy "signed-in users read bios" on public.user_bio
  for select to authenticated
  using (user_id = (select auth.uid()) or not (select private.pv_on()));

-- Each person's profile as the reader may see it: a section the reader may not see comes back empty, and `shown`
-- lists the sections that came back. p_ids null = everyone with a profile (Members, matching). Off: as before
-- (signed in: everything; visitors: the public card's columns only).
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
  v_signed boolean := (select auth.uid()) is not null;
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
           case when v_on then private.pv_allows(pe.id, 'skills', v_viewer) else v_signed end as s_skills,
           case when v_on then private.pv_allows(pe.id, 'personality', v_viewer) else v_signed end as s_personality,
           case when v_on then private.pv_allows(pe.id, 'growth', v_viewer) else v_signed end as s_growth,
           case when v_on then private.pv_allows(pe.id, 'travel', v_viewer) else v_signed end as s_travel,
           case when v_on then private.pv_allows(pe.id, 'links', v_viewer) else true end as s_links,
           case when v_on then private.pv_allows(pe.id, 'offers', v_viewer) else v_signed end as s_offers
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
         case when a.s_about and (v_on or v_signed) then a.city end,
         case when a.s_about and (v_on or v_signed) then a.country end,
         case when a.s_about and (v_on or v_signed) then a.user_types end,
         case when a.s_links then a.website_url end,
         case when a.s_links then a.instagram end,
         case when a.s_links then a.linkedin end,
         case when a.s_links then a.twitter end,
         case when a.s_about and (v_on or v_signed) then a.b_values end,
         case when a.s_about and (v_on or v_signed) then a.b_creating end,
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

-- How many people picked each skill or interest, and each two together (the flame and "You might also pick",
-- decision #95). Counts only, no names: the same for everyone, whoever may see whose skills. with_pill null = the pill
-- on its own.
drop function if exists public.pill_counts();
create or replace function public.pill_counts()
 returns table (pill text, with_pill text, people int)
 language sql stable security definer set search_path to ''
as $$
  with t as (
    select array(select distinct x from unnest(coalesce(b.skills, '{}') || coalesce(b.interests, '{}')) x where x <> '') as pills
      from public.user_bio b
     where (select auth.uid()) is not null
  )
  select a, null::text, count(*)::int from t, unnest(t.pills) a group by a
  union all
  select a, c, count(*)::int from t, unnest(t.pills) a, unnest(t.pills) c where a <> c group by a, c
$$;
revoke all on function public.pill_counts() from public, anon;
grant execute on function public.pill_counts() to authenticated;
