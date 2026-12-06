/**
 * Who may read and who may write a circle's roles and guides — server only. Writing is for the people who run the circle:
 * admins, its circle leads (role circle_lead with the circle in lead_circles) and the leads of its subcircles
 * (lead in org_unit_members on one of the circle's units). Every save is a commit in the second brain, so it can
 * be seen and undone there, and a row in agent_actions.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmin, isCircleLead } from '@/core/lib/roles'
import type { GuideVisibility } from './guides'

export interface GuideViewer { id: string; role: string; name: string; isLead: boolean; inCircle: boolean }

export async function guideViewer(supabase: SupabaseClient, userId: string, circle: string): Promise<GuideViewer> {
  const [{ data: profile }, { data: units }] = await Promise.all([
    supabase.from('user_profiles').select('role, lead_circles, first_name, last_name, username').eq('id', userId).maybeSingle(),
    supabase.from('org_units').select('id').eq('circle', circle),
  ])
  const role = (profile?.role as string | undefined) ?? 'explorer'
  const ids = (units ?? []).map(u => u.id as string)
  const { data: mine } = ids.length
    ? await supabase.from('org_unit_members').select('role').eq('user_id', userId).in('unit_id', ids)
    : { data: [] as { role: string }[] }
  const leadsUnit = (mine ?? []).some(m => m.role === 'lead')
  const isLead = isAdmin(role) || (isCircleLead(role) && ((profile?.lead_circles as string[] | null) ?? []).includes(circle)) || leadsUnit
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() || (profile?.username as string | null) || 'Someone'
  return { id: userId, role, name, isLead, inCircle: isLead || (mine ?? []).length > 0 }
}

/** A note's `visibility` against the viewer (joining members and up read `members` notes) */
export function mayReadGuide(vis: GuideVisibility | undefined, v: Pick<GuideViewer, 'isLead' | 'inCircle'>): boolean {
  if (vis === 'leads') return v.isLead
  if (vis === 'circle') return v.inCircle
  return true
}
