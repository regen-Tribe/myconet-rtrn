import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmin, isCircleAdmin } from '@/core/lib/roles'
import { STAYS_ON } from './config'
import { stayAccess } from './server'
import type { Stage } from './stages'
import { testProfiles, testStayIds } from './test-accounts'

/**
 * Stay requests waiting for the team's review, for the count beside People in the menu and the admins' next step.
 * A stay at Applied ('new') always heads People's "Applications to review" strip (admin/next-action.ts: its next action
 * is "Reply on WhatsApp / by email", due now), so this counts those: a request nobody has answered yet. The strip
 * also lists later early stays whose next step is due; those were already answered, so they don't count here.
 */
export const AWAITING_REVIEW: Stage[] = ['new']

export interface StaysToReview {
  count: number
  oldest: string | null
  /** The oldest request's booker, for the menu's next step ("Ana Lopez wants to stay") */
  who: { id: string | null; name: string; avatar: string | null } | null
}

const NONE: StaysToReview = { count: 0, oldest: null, who: null }

/**
 * Only for people who can open People (admins and the hospitality lead) and only when Stays is on; 0 for everyone
 * else. One query on the viewer's own client: RLS lets the team read every stay. A circle lead is checked for the
 * hosting duty first, so a lead's own stay request never counts as theirs to review.
 */
export async function loadStaysToReview(supabase: SupabaseClient, userId: string, role: string): Promise<StaysToReview> {
  if (!STAYS_ON || !isCircleAdmin(role)) return NONE
  if (!isAdmin(role) && !(await stayAccess(supabase, userId)).host) return NONE
  const [{ data }, tests] = await Promise.all([
    supabase.from('stays')
      .select('id, created_at, booker_id, stay_people(first_name, last_name, is_booker, profile_id, user_profiles(avatar_url))')
      .in('stage', AWAITING_REVIEW).order('created_at').limit(500),
    testProfiles(supabase),
  ])
  type Person = { first_name: string; last_name: string | null; is_booker: boolean; profile_id: string | null; user_profiles: { avatar_url: string | null } | { avatar_url: string | null }[] | null }
  type Row = { id: string; created_at: string; booker_id: string | null; stay_people: Person[] | null }
  // Test accounts' requests don't count, the same as in People (lib/test-accounts.ts)
  const all = (data ?? []) as Row[]
  const skip = testStayIds(all, all.flatMap(r => (r.stay_people ?? []).map(p => ({ stay_id: r.id, profile_id: p.profile_id }))), tests)
  const list = all.filter(r => !skip.has(r.id))
  const row = list[0]
  const p = row?.stay_people?.find(x => x.is_booker) ?? row?.stay_people?.[0]
  const prof = Array.isArray(p?.user_profiles) ? p?.user_profiles[0] : p?.user_profiles
  return {
    count: list.length,
    oldest: row?.created_at ?? null,
    who: p ? { id: p.profile_id, name: [p.first_name, p.last_name].filter(Boolean).join(' '), avatar: prof?.avatar_url ?? null } : null,
  }
}
