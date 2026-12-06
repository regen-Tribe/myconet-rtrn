import { createClient } from '@/core/lib/supabase/server'
import { EVENT_SELECT, toEvent } from '@/modules/m14-events/lib/queries'
import { redirect } from 'next/navigation'
import DashboardV4 from './DashboardV4'
import { type Values } from '@/modules/m04-blueprint/lib/blueprint-compute'
import { SIGNED_IN_PROFILE_COLUMNS, profileDetailsOf } from '@/core/lib/public-profile'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // One home per role (design review): a visitor's home is About
  if (!user) redirect('/')

  // The community's name (Blueprint) and the events still to come: all the dashboard needs here (DashboardV4 loads the rest)
  const [blueprintRes, upcomingEventsRes] = await Promise.all([
    supabase.from('blueprints').select('answers, flags, updated_at').eq('is_community', true).maybeSingle(),
    // M14 — RLS limits visitors and explorers to public events
    supabase.from('events')
      .select(EVENT_SELECT)
      // Not over yet. Asking for "started in the last day" filled the 10 rows with yesterday's daily schedule,
      // so the card went empty once a long event ended. An event with no end is kept a day and checked below.
      .or(`ends_at.gte.${new Date().toISOString()},and(ends_at.is.null,starts_at.gte.${new Date(Date.now() - 86400000).toISOString()})`)
      .order('starts_at', { ascending: true })
      .limit(10),
  ])

  // An event with no end counts for two hours (a day when it's all-day); drop the ones already over, or
  // My dashboard's "Next event" showed last night's dinner (design review newcomer check, 23 Nov)
  const now = Date.now()
  const upcomingEvents = (upcomingEventsRes.data ?? []).map(toEvent).filter(e => {
    const start = new Date(e.starts_at).getTime()
    const end = e.ends_at ? new Date(e.ends_at).getTime() : start + (e.all_day ? 86400000 : 2 * 3600000)
    return end > now
  })

  let profile: any = null
  let application: any = null
  if (user) {
    const [profileRes, applicationRes] = await Promise.all([
      supabase.from('user_profiles').select(SIGNED_IN_PROFILE_COLUMNS).eq('id', user.id).single(),
      supabase.from('applications').select('status, created_at').eq('user_id', user.id).maybeSingle(),
    ])
    profile = profileRes.data ? { ...(profileRes.data as Record<string, any>), ...(await profileDetailsOf(supabase, user.id)) } : null
    application = applicationRes.data
  }

  const blueprint = blueprintRes.data as { answers: unknown; flags: unknown; updated_at: string } | null

  const role = (profile as any)?.role ?? 'explorer'

  const bpAnswers = (blueprint?.answers ?? {}) as Values
  const projectName = (bpAnswers.project_name as string) || 'Our Community'

  return <DashboardV4 supabase={supabase} userId={user?.id ?? null} role={role} firstName={profile?.first_name || 'there'}
    communityName={projectName.split(' — ')[0]} application={application} events={upcomingEvents as any} />
}
