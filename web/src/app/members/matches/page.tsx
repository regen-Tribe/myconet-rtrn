import { createClient } from '@/core/lib/supabase/server'
import Link from 'next/link'
import { computeMatch, type Bio } from '@/modules/m01-network/lib/match-score'
import { modLabel } from '@/core/lib/module-label'
import { COMMUNITY_NAME } from '@/core/lib/instance'
import MembersViews from '@/modules/m01-network/MembersViews'
import { isJoiningOrAbove } from '@/core/lib/roles'
import { profileDetailsOf, withProfileDetails, loadBios } from '@/core/lib/public-profile'
import { Button, Card, IconTile, NextStep, PageHeader } from '@/core/components/v4'
import { MATCH_DIMENSIONS } from '@/modules/m01-network/lib/match-dimensions'
import MatchesV4 from '@/modules/m01-network/MatchesV4'
import { HowMatchingWorks } from '@/modules/m01-network/PersonCardV4'
import { LISTED } from '@/core/lib/listed'

const SCORING_DIMENSIONS = MATCH_DIMENSIONS

export default async function MatchesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return (
      <div className="v4-page">
        <PageHeader eyebrow="Members" title="Your matches" subtitle="We compare values, skills, personality, place and travel plans to find the people you’d work well with." />
        <MembersViews signedIn={false} className="mbv--page" />
        <Card className="v4-note"><IconTile name="users" tone="red" /><span>Sign in to see your matches.</span></Card>
        <div style={{ display: 'flex', gap: 8, margin: '4px 0 18px' }}><Button href="/auth/signup">Create an account</Button><Button variant="secondary" href="/auth/login">Sign in</Button></div>
        <HowMatchingWorks open />
      </div>
    )
  }

  // Matches read other people's profiles, which open at joining member (decision #71)
  const { data: me } = user ? await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle() : { data: null }
  if (user && !isJoiningOrAbove(me?.role ?? 'explorer')) {
    return (
      <div className="v4-page">
        <PageHeader eyebrow="Members" title="Your matches" subtitle="We compare values, skills, personality, place and travel plans to find the people you’d work well with." />
        <p className="v4-hint">Your matches open once you’ve joined {COMMUNITY_NAME}. <Link href="/join">Start joining</Link></p>
        <HowMatchingWorks open />
      </div>
    )
  }

  if (!user) {
    return (
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '56px 28px 80px' }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontFamily: 'var(--mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--ink-4)', marginBottom: 8 }}>
            {modLabel('01', 'Your Matches')}
          </div>
          <h1 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(24px, 3.5vw, 32px)', color: 'var(--ink)', lineHeight: 1.1, margin: '0 0 8px' }}>
            Find your people.
          </h1>
          <p style={{ fontSize: 14, color: 'var(--ink-3)', lineHeight: 1.6, margin: 0 }}>
            Create a free profile to unlock match scores — we compare your values, skills, personality, location, and travel plans to surface the people most aligned with your vision.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 28 }}>
          <Link href="/auth/signup" style={{ fontSize: 13, fontWeight: 700, color: '#fff', background: 'var(--m1)', padding: '9px 18px', borderRadius: 8, textDecoration: 'none' }}>
            Join free
          </Link>
          <Link href="/auth/login" style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-2)', padding: '9px 18px', border: '1px solid var(--rule)', borderRadius: 8, textDecoration: 'none', background: 'var(--surface)' }}>
            Sign in
          </Link>
        </div>

        <HowItWorksCard />
      </div>
    )
  }

  const [profilesRes, biosRes, myProfileRes, myBioRes] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('id, username, first_name, last_name, avatar_url')
      .match(LISTED)
      .neq('id', user.id),
    loadBios(supabase, null).then(data => ({ data })),
    profileDetailsOf(supabase, user.id),
    supabase.from('user_bio').select('*').eq('user_id', user.id).maybeSingle(),
  ])

  const people = await withProfileDetails(supabase, profilesRes.data)
  const myBio = myBioRes.data
    ? { ...myBioRes.data, city: myProfileRes.city, country: myProfileRes.country }
    : null
  const profileLocById = new Map<string, { city?: string | null; country?: string | null }>()
  for (const p of people) profileLocById.set(p.id, { city: p.city, country: p.country })
  const bioMap: Record<string, any> = {}
  for (const b of biosRes.data ?? []) {
    const loc = profileLocById.get(b.user_id) ?? {}
    bioMap[b.user_id] = { ...b, city: loc.city, country: loc.country }
  }

  const matches = people
    .map(p => {
      const { score, reasons } = computeMatch(myBio as Bio | null, bioMap[p.id] ?? null) // the jsonb columns in their shapes
      return { profile: p, bio: bioMap[p.id] ?? null, score, reasons }
    })
    .sort((a, b) => b.score - a.score)

  const topCount       = matches.filter(m => m.score >= 70).length
  const goodCount      = matches.filter(m => m.score >= 50 && m.score < 70).length
  const potentialCount = matches.filter(m => m.score < 50).length

  const cards = matches.map(m => ({
    id: m.profile.id, username: m.profile.username,
    name: [m.profile.first_name, m.profile.last_name].filter(Boolean).join(' ') || m.profile.username || 'Someone',
    avatar: m.profile.avatar_url ?? null,
    sub: [m.profile.city, m.profile.country].filter(Boolean).join(', ') || (m.profile.username ? `@${m.profile.username}` : null),
    score: m.score, reason: m.reasons.slice(0, 2).join(' · '),
    tags: [...(m.bio?.skills ?? []), ...(m.bio?.interests ?? [])],
  }))
  return (
    <div className="v4-page">
      <PageHeader eyebrow="Members" title="Your matches"
        subtitle={matches.length ? <><b>{topCount} top</b>, {goodCount} good and {potentialCount} potential matches, best first.</> : 'When other members fill in their profiles, they show up here, best match first.'} />
      <MembersViews signedIn={true} className="mbv--page" />
      {!myBio && <div style={{ marginBottom: 16 }}><NextStep eyebrow="Unlock match scores" title="Fill in your profile" text="Your values, skills, personality and travel plans find your best matches." href="/profile/edit" /></div>}
      <MatchesV4 people={cards} />
      <div style={{ marginTop: 22 }}><HowMatchingWorks /></div>
    </div>
  )
}

function HowItWorksCard() {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--rule)', borderRadius: 10, padding: '16px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>How matching works</div>
        <div style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink-4)' }}>Max 100 pts</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {SCORING_DIMENSIONS.map(d => (
          <div key={d.label} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, alignItems: 'center' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-2)' }}>{d.label}</div>
              <div style={{ fontSize: 11, color: 'var(--ink-4)', lineHeight: 1.4 }}>{d.note}</div>
            </div>
            <div style={{ fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 700, color: 'var(--ink-3)', flexShrink: 0 }}>
              {d.max} pts
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
