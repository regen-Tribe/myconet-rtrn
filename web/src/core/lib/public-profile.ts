import type { SupabaseClient } from '@supabase/supabase-js'
import { SECTION_VISIBILITY } from './instance'
import { canonicalPill, pillStats, type PillStats } from './skills-interests'

/**
 * What logged-out visitors may read about a person (the database grants only these
 * columns to visitors; see migration 20261115000100_public_profiles.sql). Signed-in
 * people read every other column except the three in PROFILE_DETAIL_COLUMNS. Ask for
 * `profileColumns(signedIn, full)` so a visitor's query never names a hidden column,
 * which the database would refuse.
 */
export const PUBLIC_PROFILE_COLUMNS =
  'id, username, first_name, last_name, avatar_url, headline, public_bio, website_url, instagram, linkedin, twitter, created_at'

/** Every column a signed-in person may name (all but PROFILE_DETAIL's city, country and user_types; never `*`) */
export const SIGNED_IN_PROFILE_COLUMNS = `${PUBLIC_PROFILE_COLUMNS}, updated_at, role, lead_circles, approved`

export function profileColumns(signedIn: boolean, full: string): string {
  return signedIn ? full : PUBLIC_PROFILE_COLUMNS
}

/** Website and social links as full URLs; people may type a handle or a link */
export function socialLinks(p: { website_url?: string | null; instagram?: string | null; linkedin?: string | null; twitter?: string | null }) {
  const handle = (v: string) => v.trim().replace(/^@/, '').replace(/\/+$/, '')
  const url = (v: string | null | undefined, base: string) => {
    if (!v?.trim()) return null
    return /^https?:\/\//i.test(v.trim()) ? v.trim() : `${base}${handle(v)}`
  }
  return [
    { key: 'website', label: 'Website', href: url(p.website_url, 'https://') },
    { key: 'instagram', label: 'Instagram', href: url(p.instagram, 'https://instagram.com/') },
    { key: 'linkedin', label: 'LinkedIn', href: url(p.linkedin, 'https://www.linkedin.com/in/') },
    { key: 'twitter', label: 'X / Twitter', href: url(p.twitter, 'https://x.com/') },
  ].filter((l): l is { key: string; label: string; href: string } => !!l.href)
}

/**
 * City, country and kinds of people open at joining member (decision #71; migration
 * 20261226000000_newcomer_access.sql). No signed-in query may name them, nor ask for `*`:
 * read them with `loadProfileDetails`, which returns only what the person may see
 * (everyone's for joining members and up, your own for anyone, nothing for visitors).
 */
export type ProfileDetails = { city: string | null; country: string | null; user_types: string[] | null }

const NO_DETAILS: ProfileDetails = { city: null, country: null, user_types: null }

export async function loadProfileDetails(supabase: SupabaseClient, ids: (string | null | undefined)[]): Promise<Map<string, ProfileDetails>> {
  const want = [...new Set(ids.filter((x): x is string => !!x))]
  if (!want.length) return new Map()
  const { data, error } = await supabase.rpc('profile_details', { p_ids: want })
  let rows = (data ?? []) as ({ id: string } & ProfileDetails)[]
  // Before the migration is applied the function doesn't exist yet and the columns are still readable
  if (error?.code === 'PGRST202') {
    const old = await supabase.from('user_profiles').select('id, city, country, user_types').in('id', want)
    rows = (old.data ?? []) as typeof rows
  }
  return new Map(rows.map(r => [r.id, { city: r.city ?? null, country: r.country ?? null, user_types: r.user_types ?? null }]))
}

/** Adds each row's city, country and kinds of people, or nulls where the reader may not see them. */
export async function withProfileDetails<T extends { id: string }>(supabase: SupabaseClient, rows: T[] | null | undefined): Promise<(T & ProfileDetails)[]> {
  const list = rows ?? []
  const details = await loadProfileDetails(supabase, list.map(r => r.id))
  return list.map(r => ({ ...r, ...(details.get(r.id) ?? NO_DETAILS) }))
}

/** One person's details, e.g. your own: `{ city, country, user_types }`, nulls when hidden. */
export async function profileDetailsOf(supabase: SupabaseClient, id: string | null | undefined): Promise<ProfileDetails> {
  if (!id) return NO_DETAILS
  return (await loadProfileDetails(supabase, [id])).get(id) ?? NO_DETAILS
}

// ── Who sees each section (SECTION_VISIBILITY; migration 20270111000000_profile_visibility.sql) ──────────────────

/** The sections a person gives an eye to, in the profile's order. "You and <community>" isn't one: it's theirs and the team's. */
export const SECTIONS = ['about', 'skills', 'offers', 'personality', 'growth', 'travel', 'links'] as const
export type SectionKey = typeof SECTIONS[number]
export type Level = 'anyone' | 'members' | 'on_site' | 'only_me'
export type Visibility = Record<SectionKey, Level>

/** The four levels, in the words the screens use (LEXICON.md) */
export const LEVELS: { id: Level; label: string; short: string; icon: 'globe' | 'users' | 'home' | 'lock'; line: string }[] = [
  { id: 'anyone',  label: 'Anyone',          short: 'Anyone',  icon: 'globe', line: 'Also people who aren’t signed in' },
  { id: 'members', label: 'Members',         short: 'Members', icon: 'users', line: 'Everyone who has joined, here or away' },
  { id: 'on_site', label: 'On site with me', short: 'On site', icon: 'home',  line: 'Only people staying here while you are' },
  { id: 'only_me', label: 'Only me',         short: 'Only me', icon: 'lock',  line: 'Nobody else' },
]

/** Growth can't be shown to anyone: at most members */
export const LEVELS_FOR = (s: SectionKey) => s === 'growth' ? LEVELS.filter(l => l.id !== 'anyone') : LEVELS

/** No choice made yet: members for everything, Growth as answered before (never wider), else only me */
export function defaultVisibility(growthVisibility?: string | null): Visibility {
  const growth: Level = growthVisibility === 'only_me' || !growthVisibility ? 'only_me'
    : growthVisibility === 'full_members' ? 'on_site' : 'members'
  return { about: 'members', skills: 'members', offers: 'members', personality: 'members', growth, travel: 'members', links: 'members' }
}

/** Your own choices (only you may read them), or the defaults */
export async function loadMyVisibility(supabase: SupabaseClient, userId: string, growthVisibility?: string | null): Promise<Visibility> {
  const { data } = await supabase.from('profile_visibility').select('about, skills, offers, personality, growth, travel, links').eq('user_id', userId).maybeSingle()
  return { ...defaultVisibility(growthVisibility), ...((data ?? {}) as Partial<Visibility>) }
}

export async function saveMyVisibility(supabase: SupabaseClient, userId: string, v: Visibility) {
  return supabase.from('profile_visibility').upsert({ user_id: userId, ...v }, { onConflict: 'user_id' })
}

/** A person's profile as the reader may see it: hidden sections come back null; `shown` lists the ones that came back */
export type ProfileSections = {
  id: string; shown: SectionKey[]
  headline: string | null; public_bio: string | null; city: string | null; country: string | null; user_types: string[] | null
  website_url: string | null; instagram: string | null; linkedin: string | null; twitter: string | null
  values_principles: string | null; what_creating: string | null; skills: string[] | null; interests: string[] | null
  personality_details: Record<string, unknown> | null; archetypes: Record<string, unknown> | null; goals: string | null
  places_traveling: unknown[] | null
}

/** profile_sections() for these people (null = everyone). Null when the function isn't there yet (migration not applied). */
export async function loadProfileSections(supabase: SupabaseClient, ids: string[] | null): Promise<ProfileSections[] | null> {
  if (ids && !ids.length) return []
  const { data, error } = await supabase.rpc('profile_sections', { p_ids: ids })
  if (error) return null
  return (data ?? []) as ProfileSections[]
}

const BIO_KEYS = ['values_principles', 'what_creating', 'skills', 'interests', 'personality_details', 'archetypes', 'goals', 'places_traveling'] as const

/**
 * Other people's bios (`user_bio` rows), only what the reader may see. With SECTION_VISIBILITY the database lets you
 * read only your own bio directly, so everyone else's comes through profile_sections(); without it (or before the
 * migration is applied), straight from the table as before. ids null = everyone.
 */
export async function loadBios(supabase: SupabaseClient, ids: string[] | null): Promise<Record<string, any>[]> {
  if (SECTION_VISIBILITY) {
    const rows = await loadProfileSections(supabase, ids)
    if (rows) {
      return rows
        .map(r => ({ user_id: r.id, ...Object.fromEntries(BIO_KEYS.map(k => [k, r[k]])) }) as Record<string, any>)
        .filter(r => BIO_KEYS.some(k => r[k] != null))
    }
  }
  const q = supabase.from('user_bio').select('*')
  const { data } = ids ? await q.in('user_id', ids) : await q
  return (data ?? []) as Record<string, any>[]
}

/** How many people picked each pill, and each two together (the flame and suggestions, decision #95): counts only */
export async function loadPillStats(supabase: SupabaseClient): Promise<PillStats> {
  if (SECTION_VISIBILITY) {
    const { data, error } = await supabase.rpc('pill_counts')
    if (!error) {
      const count: Record<string, number> = {}
      const together: Record<string, Record<string, number>> = {}
      for (const r of (data ?? []) as { pill: string; with_pill: string | null; people: number }[]) {
        const a = canonicalPill(r.pill)
        if (!a) continue
        if (r.with_pill == null) { count[a] = (count[a] ?? 0) + r.people; continue }
        const b = canonicalPill(r.with_pill)
        if (b && b !== a) (together[a] ??= {})[b] = (together[a][b] ?? 0) + r.people
      }
      return { count, together }
    }
  }
  const { data } = await supabase.from('user_bio').select('skills, interests')
  return pillStats(((data ?? []) as { skills: string[] | null; interests: string[] | null }[]).flatMap(x => [x.skills, x.interests]))
}
