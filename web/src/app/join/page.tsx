import { createClient } from '@/core/lib/supabase/server'
import { profileDetailsOf, loadPillStats } from '@/core/lib/public-profile'
import { JOIN_AT_ONCE } from '@/core/lib/instance'
import JoinNowPage from '@/modules/m05-join/JoinNowPage'
import JoinReview from '@/modules/m05-join/JoinReview'
import type { JoinStepKey } from '@/core/lib/join-path'
import { loadJoinQuestions } from '@/modules/m05-join/applications-server'
import { pillStats } from '@/core/lib/skills-interests'

export default async function JoinPage(props: { searchParams?: Promise<{ step?: string; part?: string; invite?: string; preview?: string }> }) {
  // Joining at once (decision #107): the first onboarding, six short screens after Welcome, no steward
  if (JOIN_AT_ONCE) return <JoinNowPage searchParams={props.searchParams} />

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const questions = await loadJoinQuestions(supabase)

  let role = 'explorer'
  if (user) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()
    role = profile?.role ?? 'explorer'
  }

  // Always fetch the community's values: step 1 shows them to everyone
  const { data: valuesData } = await supabase
    .from('community_values')
    .select('id, title, description, sort_order')
    .order('sort_order')
  const communityValues = (valuesData ?? []) as { id: string; title: string; description: string; sort_order: number }[]

  let existingApplication: { status: string; answers: Record<string, string>; created_at: string } | null = null
  let userProfile: { first_name: string | null; last_name: string | null; headline: string | null; city: string | null; country: string | null; avatar_url?: string | null } | null = null
  let signedValueIds: string[] = []

  if (user) {
    const [appRes, profileRes, signaturesRes] = await Promise.all([
      supabase
        .from('applications')
        .select('status, answers, created_at')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('user_profiles')
        .select('first_name, last_name, headline, avatar_url, public_bio')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('value_signatures')
        .select('value_id')
        .eq('user_id', user.id),
    ])

    existingApplication = appRes.data as any
    userProfile = profileRes.data ? { ...profileRes.data, ...(await profileDetailsOf(supabase, user.id)) } as any : null
    signedValueIds = (signaturesRes.data ?? []).map((s: any) => s.value_id)
  }

  // The design review's Join: three steps (Get to know us · About you · Apply, #80 #81), the same as the menu's next step
  const params = await props.searchParams
  const step = params?.step
  // Step 2 starts from what the person already has: skills, interests, values, requests (#81, #89, #90), and
  // how many people here list each pill, for "Popular here" and "You might also pick" (counts only, no names)
  const [bioRes, requestRes, everyoneRes] = user
    ? await Promise.all([
        supabase.from('user_bio').select('skills, interests, values_principles').eq('user_id', user.id).maybeSingle(),
        supabase.from('user_requests').select('id, request_text').eq('user_id', user.id).order('created_at'),
        loadPillStats(supabase),
      ])
    : [{ data: null }, { data: null }, null]
  const b = bioRes.data as { skills: string[] | null; interests: string[] | null; values_principles: string | null } | null
  return (
    <JoinReview userId={user?.id ?? null} role={role} values={communityValues} initialSigned={signedValueIds} questions={questions}
      profile={userProfile}
      bio={b ? { skills: b.skills ?? [], interests: b.interests ?? [], values_principles: b.values_principles } : null}
      requests={(requestRes.data ?? []) as { id: string; request_text: string }[]}
      pillStats={everyoneRes ?? pillStats([])}
      application={existingApplication}
      initialStep={(['values', 'profile', 'application'] as const).find(k => k === step) as JoinStepKey | undefined ?? null}
      initialPart={Math.max(0, (Number(params?.part) || 1) - 1)} />
  )
}
