import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmin, isCircleAdmin, isFullMember, isJoiningOrAbove } from './roles'
import { fmtTaskWhen } from './tasks'
import { BOOKING_REQUESTS } from './nav'
import { DESIGN_REVIEW, JOIN_AT_ONCE, NEXT_STEP_MINE } from './instance'
import { JOIN_REVIEWER, loadJoinPath } from './join-path'
import { loadProfileCompletion, missingLine } from './profile-completion'
// Protopia core exception (instance/LOCAL-CHANGES.md, behind "stays"): the count of stay requests beside People
import { loadStaysToReview } from '@/modules/m20-stays/lib/review-count'
import { STAY_SETTINGS } from '@/modules/m20-stays/lib/config'

/**
 * What the v4 menu shows for one person: the green next step on top and the
 * counts beside My dashboard, Applications, Bookings and People (stay requests to review). Loaded once per page
 * in layout.tsx, only when the community uses the v4 look. Every query runs
 * with the viewer's own session, so RLS decides what they can count.
 */

export interface NextStep {
  title: string
  line: string
  href: string
  /** A second, quieter link beside the step (signed out: Sign in) */
  alt?: { label: string; href: string }
  /** The person waiting on you, shown as their photo (or initial) on the card */
  who?: { id: string | null; name: string; avatar: string | null }
  /** Opens another site (a review page) in a new tab */
  external?: boolean
}

export interface MenuState {
  next: NextStep | null
  /** 0 explorer · 1 joining member · 2 member; null when signed out (orientation review O3) */
  journey: 0 | 1 | 2 | null
  /** Design review: the join path's three steps, shown as marks on the next step instead of the role journey */
  progress?: { label: string; done: boolean }[]
  /** people: stay requests waiting for the team's review (m20-stays › review-count), for admins and the hospitality lead */
  counts: { tasks: number; applications: number; bookings: number; people: number }
  /** Stays: which of Join the portal / Stay with us / Your stay to show (set in layout.tsx; m20-stays › stayCta) */
  cta?: import('@/modules/m20-stays/lib/my-stay').StayCta | null
  /** Who's signed in, for the foot of the menu (set in layout.tsx) */
  me?: { name: string; avatar: string | null; username: string | null; tier?: string | null } | null
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export async function loadMenuState(supabase: SupabaseClient, userId: string | null, role: string): Promise<MenuState> {
  const counts = { tasks: 0, applications: 0, bookings: 0, people: 0 }

  if (!userId) {
    return {
      next: { title: 'Create account', line: 'Look around first; nothing you do here breaks anything.', href: '/auth/signup', alt: { label: 'Sign in', href: '/auth/login' } },
      journey: null,
      counts,
    }
  }

  if (DESIGN_REVIEW) return reviewMenuState(supabase, userId, role)

  const lead = isCircleAdmin(role)
  const [tasksRes, myTaskRes, appsRes, bookingsRes, stays] = await Promise.all([
    supabase.from('deliverables').select('id', { count: 'exact', head: true }).eq('assignee_id', userId).neq('status', 'done'),
    isFullMember(role)
      ? supabase.from('deliverables').select('id, title, project_id, due_date, due_time, projects(title)')
          .eq('assignee_id', userId).neq('status', 'done')
          .order('due_date', { ascending: true, nullsFirst: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    lead ? supabase.from('applications').select('id', { count: 'exact', head: true }).eq('status', 'pending') : Promise.resolve({ count: 0 }),
    lead ? supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'pending') : Promise.resolve({ count: 0 }),
    loadStaysToReview(supabase, userId, role),
  ])
  counts.people = stays.count
  counts.tasks = tasksRes.count ?? 0
  counts.applications = appsRes.count ?? 0
  counts.bookings = bookingsRes.count ?? 0

  // Explorer: start joining (or wait for an answer once the application is in)
  if (!isJoiningOrAbove(role)) {
    const { data: app } = await supabase.from('applications').select('status').eq('user_id', userId).maybeSingle()
    const waiting = app?.status === 'pending' || app?.status === 'reviewing'
    return {
      next: waiting
        ? { title: DESIGN_REVIEW ? 'You’ve asked to join' : 'Your application is in', line: `${cap(JOIN_REVIEWER)} reads it and answers you.`, href: '/join' }
        : { title: 'Start joining', line: 'Joining lets you offer help on tasks and ask to join a circle.', href: '/join' },
      journey: 0,
      counts,
    }
  }

  // Joining member: the first agreement makes you a member
  if (!isFullMember(role)) {
    const { count: waiting } = await supabase.from('collaboration_agreements').select('id', { count: 'exact', head: true })
      .eq('user_id', userId).eq('status', 'pending')
    return {
      next: waiting
        ? { title: 'Waiting for an answer', line: 'A task lead is reading your agreement.', href: '/agreements' }
        : { title: 'Your first agreement', line: 'One accepted agreement makes you a member.', href: '/operations' },
      journey: 1,
      counts,
    }
  }

  // Leads and admins: what's waiting for them first (a new stay request first: nobody has answered it yet)
  if (counts.people) {
    return { next: { title: plural(counts.people, 'stay request'), line: 'Waiting for an answer in People.', href: '/admin/people' }, journey: 2, counts }
  }
  if (isAdmin(role) && counts.bookings) {
    return { next: { title: plural(counts.bookings, 'booking request'), line: `Answer them in ${BOOKING_REQUESTS.where}.`, href: BOOKING_REQUESTS.href }, journey: 2, counts }
  }
  if (lead && counts.applications) {
    return { next: { title: plural(counts.applications, 'join application'), line: 'Accept or decline them this week.', href: '/admin/applications' }, journey: 2, counts }
  }

  // Everyone else: your next task, or a project to help on
  const t = myTaskRes.data as { id: string; title: string; project_id: string | null; due_date: string | null; due_time: string | null; projects: { title: string } | { title: string }[] | null } | null
  if (t) {
    const project = Array.isArray(t.projects) ? t.projects[0] : t.projects
    const bits = ['Your task', project?.title ? `on ${project.title}` : '', t.due_date ? `· due ${fmtTaskWhen(t.due_date, t.due_time)}` : ''].filter(Boolean)
    return {
      next: { title: t.title, line: bits.join(' '), href: t.project_id ? `/operations/${t.project_id}?task=${t.id}` : `/operations?task=${t.id}` },
      journey: 2,
      counts,
    }
  }
  return { next: { title: 'Find a task to help on', line: 'Offer what you can give.', href: '/operations' }, journey: 2, counts }
}

/* ─── The design review's next step (instance/design/ux-review-2026-11-22.html › Onboarding & orientation) ───
 * One most useful action per person, the same one My dashboard shows (DashboardV4 reads this too):
 *   explorer         → Start joining, then the next of the three join steps (core/lib/join-path.ts)
 *   joining member   → finish the profile, then the first agreement (it makes you a member)
 *   everyone joined, with "nextStepMine" (otherwise everyoneStep below, as before) → only what's really theirs,
 *   first match wins (Sonia, 29 Nov, design/decisions.md #134):
 *     1. a person waiting on you (join application, stay request, booking request; leads and admins), the oldest,
 *        with their name and photo
 *     2. a review of the stay you just left (two weeks after check-out, when stays.reviewUrl is set)
 *     3. your late tasks (one: its title; more: how many)
 *     4. your task due today or tomorrow
 *     5. your profile under 60%
 *   Nothing else: no card. Assistant drafts stay in Operations' "Drafts to confirm" (they aren't anyone's step,
 *   replaces #20), votes in Governance, and there's no "Find a task to help on" filler.
 */

const DAY = 864e5
const URGENT = 2 * DAY
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / DAY)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}
const closesIn = (iso: string | null) => {
  if (!iso) return 'Open for votes'
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / DAY)
  return d <= 0 ? 'Closes today' : d === 1 ? 'Closes tomorrow' : `${d} days left to vote`
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const PERSON = 'id, first_name, last_name, username, avatar_url'
type Person = { id: string; first_name: string | null; last_name: string | null; username: string | null; avatar_url: string | null }
type Waiting = { created_at: string; user_profiles: Person | Person[] | null }
const whoOf = (w: Waiting | undefined): NextStep['who'] => {
  const p = Array.isArray(w?.user_profiles) ? w?.user_profiles[0] : w?.user_profiles
  if (!p) return undefined
  return { id: p.id, name: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username || 'Someone', avatar: p.avatar_url }
}
/** A calendar day in the community's time zone, as task due dates are written ("2026-11-29") */
const dayKey = (offset = 0) => {
  const d = new Date(Date.now() + offset * DAY)
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: process.env.COMMUNITY_TIME_ZONE || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  } catch { return d.toISOString().slice(0, 10) }
}

async function reviewMenuState(supabase: SupabaseClient, userId: string, role: string): Promise<MenuState> {
  const lead = isCircleAdmin(role)
  const admin = isAdmin(role)
  const member = isFullMember(role)
  const [tasksRes, appsRes, bookingsRes, stays] = await Promise.all([
    supabase.from('deliverables').select('id', { count: 'exact', head: true }).eq('assignee_id', userId).neq('status', 'done'),
    lead ? supabase.from('applications').select(`created_at, user_profiles!applications_user_id_fkey(${PERSON})`, { count: 'exact' }).eq('status', 'pending').order('created_at').limit(1)
      : Promise.resolve({ data: [] as Waiting[], count: 0 }),
    admin ? supabase.from('bookings').select(`created_at, user_profiles!bookings_user_id_fkey(${PERSON})`, { count: 'exact' }).eq('status', 'pending').order('created_at').limit(1)
      : Promise.resolve({ data: [] as Waiting[], count: 0 }),
    loadStaysToReview(supabase, userId, role),
  ])
  const counts = { tasks: tasksRes.count ?? 0, applications: appsRes.count ?? 0, bookings: bookingsRes.count ?? 0, people: stays.count }

  // Explorer: the three join steps. With the design review every step happens inside Start joining, one focused
  // flow (Sonia, 24 Nov; About opens in a new tab from there); without it, the profile is in Edit profile
  const stepHref = (key: string) => DESIGN_REVIEW
    ? `/join?step=${key}`
    : (key === 'profile' ? '/profile/edit' : `/join?step=${key}`)
  if (!isJoiningOrAbove(role) && JOIN_AT_ONCE) {
    return { next: { title: 'Start joining', line: 'A few short questions, and you’re in.', href: '/join' }, journey: 0, progress: [{ label: 'About you', done: false }], counts }
  }
  if (!isJoiningOrAbove(role)) {
    const path = await loadJoinPath(supabase, userId, role)
    const progress = path.steps.map(x => ({ label: x.label, done: x.done }))
    const waiting = path.application === 'pending' || path.application === 'reviewing'
    if (waiting) return { next: { title: DESIGN_REVIEW ? 'You’ve asked to join' : 'Your application is in', line: `${cap(JOIN_REVIEWER)} ${DESIGN_REVIEW ? 'welcomes you' : 'answers'} within a week.`, href: '/join' }, journey: 0, progress, counts }
    const short = path.steps.length === 2 ? 'Two short steps.' : 'Three short steps.'
    if (!path.next) return { next: { title: 'Start joining', line: short, href: '/join' }, journey: 0, progress, counts }
    const at = path.steps.indexOf(path.next)
    return {
      next: path.doneCount === 0 && path.application !== 'rejected'
        ? { title: 'Start joining', line: short, href: '/join' }
        : { title: path.next.title, line: `Start joining · step ${at + 1} of ${path.steps.length}`, href: stepHref(path.next.key) },
      journey: 0, progress, counts,
    }
  }

  // Joining member: a profile people can recognise, then the first agreement
  if (!member) {
    const [{ data: me }, { data: offered }] = await Promise.all([
      supabase.from('user_profiles').select('avatar_url, headline').eq('id', userId).maybeSingle(),
      // The task they offered to help on: "Waiting for an answer" opens it, not the parked Agreements page (#78)
      supabase.from('collaboration_agreements').select('project_id').eq('user_id', userId).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (!me?.avatar_url || !me?.headline) {
      return { next: { title: 'Add a photo and a line about you', line: 'So people know who’s offering to help.', href: '/profile/edit' }, journey: 1, counts }
    }
    return {
      next: offered
        ? { title: 'Waiting for an answer', line: 'A task lead is reading your offer to help.', href: `/operations/${offered.project_id}` }
        : { title: 'Your first agreement', line: 'One accepted agreement makes you a member.', href: '/operations' },
      journey: 1, counts,
    }
  }

  // Without "nextStepMine" the community keeps the earlier next step (drafts, votes, "Find a task to help on")
  if (!NEXT_STEP_MINE) {
    return everyoneStep(supabase, userId, lead, admin, counts, (appsRes.data?.[0] as Waiting | undefined)?.created_at ?? null,
      (bookingsRes.data?.[0] as Waiting | undefined)?.created_at ?? null, stays.oldest)
  }

  // 1. A person waiting on you (leads and admins; RLS and the queries above decide who counts): a stay request first,
  // the same as without the design review (nobody has answered it yet, and a guest is choosing dates; QA, 29 Nov: the
  // card showed older booking requests while a stay request waited), then the oldest of the others
  const waiting = ([
    ['stay', counts.people, stays.oldest ? { created_at: stays.oldest, user_profiles: null } as Waiting : undefined],
    ['application', counts.applications, appsRes.data?.[0] as Waiting | undefined],
    ['booking', counts.bookings, bookingsRes.data?.[0] as Waiting | undefined],
  ] as const).filter(([, n, w]) => n > 0 && w?.created_at)
    .sort((a, b) => Number(b[0] === 'stay') - Number(a[0] === 'stay') || a[2]!.created_at.localeCompare(b[2]!.created_at))
  if (waiting.length) {
    const [kind, n, w] = waiting[0]
    const who = kind === 'stay' ? stays.who ?? undefined : whoOf(w)
    const name = who?.name || 'Someone'
    const more = n > 1 ? ` · ${n - 1} more waiting` : ''
    const when = ago(w!.created_at)
    if (kind === 'application') return { next: { title: `${name} asked to join`, line: `Join application · ${when}${more}`, href: '/admin/applications', who }, journey: 2, counts }
    if (kind === 'stay') return { next: { title: `${name} wants to stay`, line: `Stay request · ${when}${more}`, href: '/admin/people', who }, journey: 2, counts }
    return { next: { title: `${name} asked to book`, line: `Booking request · ${when}${more}`, href: BOOKING_REQUESTS.href, who }, journey: 2, counts }
  }

  const today = dayKey(), tomorrow = dayKey(1)
  const [dueRes, review, completion] = await Promise.all([
    // Your own confirmed tasks due by tomorrow, the oldest date first. Ideas, Review and drafts aren't late (isTaskOverdue)
    supabase.from('deliverables').select('id, title, project_id, due_date, due_time, projects(title)')
      .eq('assignee_id', userId).not('status', 'in', '(done,review,pending,later)').not('needs_review', 'is', true)
      .not('due_date', 'is', null).lte('due_date', tomorrow)
      .order('due_date', { ascending: true }).limit(50),
    reviewStep(supabase, userId, today),
    loadProfileCompletion(supabase, userId),
  ])

  // 2. A review of the stay you just left
  if (review) return { next: review, journey: 2, counts }

  type Task = { id: string; title: string; project_id: string | null; due_date: string; due_time: string | null; projects: { title: string } | { title: string }[] | null }
  const tasks = (dueRes.data ?? []) as Task[]
  const href = (t: Task) => t.project_id ? `/operations/${t.project_id}?task=${t.id}` : `/operations?task=${t.id}`
  const on = (t: Task) => { const p = Array.isArray(t.projects) ? t.projects[0] : t.projects; return p?.title ? ` · ${p.title}` : '' }

  // 3. Your late tasks: one by name, more as how many (the oldest opens)
  const late = tasks.filter(t => t.due_date < today)
  if (late.length === 1) return { next: { title: late[0].title, line: `Late · was due ${fmtTaskWhen(late[0].due_date, late[0].due_time)}`, href: href(late[0]) }, journey: 2, counts }
  if (late.length > 1) return { next: { title: `${late.length} of your tasks are late`, line: `Oldest: ${late[0].title}`, href: href(late[0]) }, journey: 2, counts }

  // 4. Your task due today or tomorrow
  const soon = tasks.find(t => t.due_date >= today)
  if (soon) return { next: { title: soon.title, line: `Due ${soon.due_date === today ? 'today' : 'tomorrow'}${soon.due_time ? ` · ${fmtTaskWhen(soon.due_date, soon.due_time).split(' · ')[1]}` : ''}${on(soon)}`, href: href(soon) }, journey: 2, counts }

  // 5. Your profile under 60%
  if (completion.pct < 60) return { next: { title: 'Finish your profile', line: `${missingLine(completion)} · ${completion.pct}%`, href: '/profile/edit' }, journey: 2, counts }

  return { next: null, journey: 2, counts }
}

/** A stay that ended in the last two weeks, when the community has a review page (stays.reviewUrl) */
async function reviewStep(supabase: SupabaseClient, userId: string, today: string): Promise<NextStep | null> {
  const url = STAY_SETTINGS?.reviewUrl
  if (!url) return null
  const since = dayKey(-14)
  const [{ data: people }, { data: booked }] = await Promise.all([
    supabase.from('stay_people').select('stay_id').eq('profile_id', userId).limit(30),
    supabase.from('stays').select('id').eq('booker_id', userId).limit(30),
  ])
  const ids = [...new Set([...(people ?? []).map(p => p.stay_id as string), ...(booked ?? []).map(s => s.id as string)])]
  if (!ids.length) return null
  const { data } = await supabase.from('stays').select('id').in('id', ids).eq('stage', 'left')
    .gte('check_out', since).lte('check_out', today).limit(1)
  if (!data?.length) return null
  return { title: 'Leave a review of your stay', line: 'A few words help the next guest find us.', href: url, external: true }
}

/**
 * The next step without "nextStepMine" (every community but those that turn it on): the oldest thing waiting on a
 * lead or admin, a draft to decide among them (design/decisions.md #20); for members what's due within two days, a
 * profile under 70%, a vote, a task, else "Find a task to help on". Kept as it was before #134.
 */
async function everyoneStep(
  supabase: SupabaseClient, userId: string, lead: boolean, admin: boolean, counts: MenuState['counts'],
  appsAt: string | null, bookingsAt: string | null, staysAt: string | null,
): Promise<MenuState> {
  // Circle leads and admins: the oldest thing waiting on them (Oscar's "to decide" list stays in Operations; this links to it)
  if (lead) {
    // One draft at a time, the oldest they may decide (Sonia, design/decisions.md #20): a pile of 80 isn't a step
    let drafts: { count: number; oldest: string | null; first: { id: string; title: string; project_id: string | null } | null } = { count: 0, oldest: null, first: null }
    let q = supabase.from('deliverables').select('id, title, project_id, created_at, circle', { count: 'exact' }).eq('needs_review', true).order('created_at').limit(1)
    if (!admin) {
      const { data: me } = await supabase.from('user_profiles').select('lead_circles').eq('id', userId).maybeSingle()
      const mine = ((me?.lead_circles ?? []) as string[])
      q = mine.length ? q.in('circle', mine) : q.eq('id', '00000000-0000-0000-0000-000000000000')
    }
    const { data, count } = await q
    const d0 = data?.[0] as { id: string; title: string; project_id: string | null; created_at: string } | undefined
    drafts = { count: count ?? 0, oldest: d0?.created_at ?? null, first: d0 ? { id: d0.id, title: d0.title, project_id: d0.project_id } : null }
    const waiting = ([
      ['application', counts.applications, appsAt],
      ['booking', counts.bookings, bookingsAt],
      ['stay', counts.people, staysAt],
      ['draft', drafts.count, drafts.oldest],
    ] as const).filter(([, n, at]) => n > 0 && at).sort((a, b) => a[2]!.localeCompare(b[2]!))
    const [kind, n, at] = waiting[0] ?? []
    if (kind === 'application') return { next: { title: plural(n!, 'join application'), line: `Oldest from ${ago(at!)}`, href: '/admin/applications' }, journey: 2, counts }
    if (kind === 'stay') return { next: { title: plural(n!, 'stay request'), line: `To review in People · oldest from ${ago(at!)}`, href: '/admin/people' }, journey: 2, counts }
    if (kind === 'booking') return { next: { title: plural(n!, 'booking request'), line: `Oldest from ${ago(at!)}`, href: BOOKING_REQUESTS.href }, journey: 2, counts }
    if (kind === 'draft') {
      // The arrow opens that draft's pop-up (same address as the task pop-up's own link); Oscar's to-decide list is untouched
      const d = drafts.first!
      return { next: {
        title: `Decide: ${d.title}`,
        line: `${n} waiting · oldest from ${ago(at!)}`,
        href: d.project_id ? `/operations/${d.project_id}?task=${d.id}` : `/operations?task=${d.id}`,
      }, journey: 2, counts }
    }
  }

  // Members: what's due soonest, else the profile, else a vote or a task
  const [taskRes, proposalsRes, votesRes, completion] = await Promise.all([
    supabase.from('deliverables').select('id, title, project_id, due_date, due_time, projects(title)')
      .eq('assignee_id', userId).neq('status', 'done')
      .order('due_date', { ascending: true, nullsFirst: false }).limit(1).maybeSingle(),
    supabase.from('proposals').select('id, title, closes_at').eq('status', 'open').order('closes_at', { ascending: true, nullsFirst: false }).limit(10),
    supabase.from('proposal_votes').select('proposal_id').eq('user_id', userId),
    loadProfileCompletion(supabase, userId),
  ])
  const t = taskRes.data as { id: string; title: string; project_id: string | null; due_date: string | null; due_time: string | null; projects: { title: string } | { title: string }[] | null } | null
  const voted = new Set(((votesRes.data ?? []) as { proposal_id: string }[]).map(v => v.proposal_id))
  const vote = ((proposalsRes.data ?? []) as { id: string; title: string; closes_at: string | null }[]).find(p => !voted.has(p.id)) ?? null

  const taskStep = t && (() => {
    const project = Array.isArray(t.projects) ? t.projects[0] : t.projects
    const bits = ['Your task', project?.title ? `on ${project.title}` : '', t.due_date ? `· due ${fmtTaskWhen(t.due_date, t.due_time)}` : ''].filter(Boolean)
    return { title: t.title, line: bits.join(' '), href: t.project_id ? `/operations/${t.project_id}?task=${t.id}` : `/operations?task=${t.id}` }
  })()
  const voteStep = vote && { title: `Vote on ${vote.title}`, line: closesIn(vote.closes_at), href: '/governance' }
  const taskDue = t?.due_date ? new Date(`${t.due_date}T23:59:59`).getTime() : Infinity
  const voteDue = vote?.closes_at ? new Date(vote.closes_at).getTime() : Infinity
  const soon = Date.now() + URGENT

  if (taskStep && taskDue <= soon && taskDue <= voteDue) return { next: taskStep, journey: 2, counts }
  if (voteStep && voteDue <= soon) return { next: voteStep, journey: 2, counts }
  if (completion.pct < 70) return { next: { title: 'Finish your profile', line: `${missingLine(completion)} · ${completion.pct}%`, href: '/profile/edit' }, journey: 2, counts }
  if (voteStep) return { next: voteStep, journey: 2, counts }
  if (taskStep) return { next: taskStep, journey: 2, counts }
  return { next: { title: 'Find a task to help on', line: 'Offer what you can give.', href: '/operations' }, journey: 2, counts }
}
