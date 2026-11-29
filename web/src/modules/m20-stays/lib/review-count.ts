import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmin, isCircleAdmin } from '@/core/lib/roles'
import { STAYS_ON } from './config'
import { stayAccess } from './server'
import type { Stage } from './stages'

/**
 * Stay requests waiting for the team's review, for the count beside People in the menu and the admins' next step.
 * A stay at Applied ('new') always heads People's "Applications to review" strip (admin/next-action.ts: its next action
 * is "Reply on WhatsApp / by email", due now), so this counts those: a request nobody has answered yet. The strip
 * also lists later early stays whose next step is due; those were already answered, so they don't count here.
 */
export const AWAITING_REVIEW: Stage[] = ['new']

export interface StaysToReview { count: number; oldest: string | null }

const NONE: StaysToReview = { count: 0, oldest: null }

/**
 * Only for people who can open People (admins and the hospitality lead) and only when Stays is on; 0 for everyone
 * else. One query on the viewer's own client: RLS lets the team read every stay. A circle lead is checked for the
 * hosting duty first, so a lead's own stay request never counts as theirs to review.
 */
export async function loadStaysToReview(supabase: SupabaseClient, userId: string, role: string): Promise<StaysToReview> {
  if (!STAYS_ON || !isCircleAdmin(role)) return NONE
  if (!isAdmin(role) && !(await stayAccess(supabase, userId)).host) return NONE
  const { data, count } = await supabase.from('stays').select('created_at', { count: 'exact' })
    .in('stage', AWAITING_REVIEW).order('created_at').limit(1)
  return { count: count ?? 0, oldest: (data?.[0]?.created_at as string | undefined) ?? null }
}
