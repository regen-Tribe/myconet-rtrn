/**
 * What the v4 Circles pages show beyond the org chart (v4.63.0) — server only: people's photos, each circle's
 * open tasks, its coming meetings (calendar events tagged with the circle), its meeting notes, and its roles and
 * guides (the notes people keep in the circle's folder of the second brain). RLS decides what each person sees.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { listPaths, readFile, secondBrainOn } from '@/modules/m18-meetings/lib/second-brain'
import { kindOf, linkedOrder, parseGuide, roleOf, splitSections, summaryOf, type GuideKind } from './guides'
import { guideViewer, mayReadGuide } from './guide-access'

export type CircleTask = {
  id: string; title: string; status: string; due_date: string | null; circle: string | null
  assignee_id: string | null; assignee_name: string | null; project_id: string | null; project_title: string | null
  /** The subcircle it's given to (org_units id) */
  team_id: string | null
}
export type CircleEvent = { id: string; title: string; starts_at: string; all_day: boolean; circle: string; location: string | null }
export type CircleMeeting = { id: string; title: string | null; meeting_date: string | null; circle: string; team_id?: string | null }
/**
 * A note in the circle's folder that isn't a role's. It's a guide (`other` false) when it sits in the circle's `guides/`
 * folder (or an older `sops/`); any other note (plans, research, references) is `other`, folded on the tab. `group` is its
 * topic (the first subfolder inside guides/, or of the circle's folder for other notes; null at the top), `sub` any deeper folders
 */
export type CircleGuide = { path: string; name: string; group: string | null; sub: string | null; kind: GuideKind; other: boolean }
/** One of a role's responsibilities, as its row shows it */
export type CircleResponsibility = { path: string; slug: string; title: string; summary: string; heldBy: string[]; timeDaily: string | null; timeWeekly: string | null; when: string | null }
/**
 * A role (roles/<role>/README.md, or an older roles/<role>.md) with the roles inside it (a lead's: roles/<lead>/<role>/)
 * and its responsibilities, each in the order its README lists them. `key` is its folder under roles/.
 */
export type CircleRole = {
  path: string | null; key: string; slug: string; title: string; summary: string; status: string | null; heldBy: string[]; subcircle: string | null
  timeDaily: string | null; timeWeekly: string | null; roles: CircleRole[]; responsibilities: CircleResponsibility[]
}

/** The notes at the top first, then each topic */
const GROUP_ORDER = (g: string | null) => g === null ? 0 : 1

/** "running-at-100" → "Running at 100" */
export const readableName = (s: string) => { const t = s.replace(/\.md$/, '').replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1) }

export type CircleExtras = {
  /** user id → photo URL */
  avatars: Record<string, string>
  tasks: CircleTask[]
  upcoming: CircleEvent[]
  meetings: CircleMeeting[]
  /** The open circle's guides other than its roles; null when no second brain is set up (or no circle is open) */
  guides: CircleGuide[] | null
  /** The open circle's roles, each with its responsibilities (only the notes the viewer may read) */
  roles: CircleRole[] | null
  /** The open circle's folder in the second brain */
  guideFolder: string | null
}

const clean = (p: string) => p.replace(/^\/+|\/+$/g, '')

/** The circle's folder in the second brain: circles.brain_folder, else its slug */
export async function circleFolderOf(supabase: SupabaseClient, slug: string): Promise<string> {
  const { data } = await supabase.from('circles').select('brain_folder').eq('slug', slug).maybeSingle()
  return clean((data?.brain_folder as string | null) || slug)
}

/** Every circle's folder, to open links between notes in the portal */
export async function circleFolders(supabase: SupabaseClient): Promise<{ slug: string; folder: string }[]> {
  const { data } = await supabase.from('circles').select('slug, brain_folder')
  return (data ?? []).map(r => ({ slug: r.slug as string, folder: clean((r.brain_folder as string | null) || (r.slug as string)) }))
}

/** A path is one of this circle's guides: a markdown note in its folder that isn't its index, board or a meeting */
export function isGuidePath(path: string, folder: string): boolean {
  if (!path.startsWith(`${folder}/`) || !path.endsWith('.md') || path.includes('..')) return false
  const rest = path.slice(folder.length + 1)
  if (/^(README|board)\.md$/i.test(rest) || /(^|\/)transcripts\//.test(rest)) return false
  const skip = [process.env.KNOWLEDGE_MEETINGS_FOLDER, process.env.KNOWLEDGE_BOARD_FOLDER].filter((x): x is string => !!x).map(clean)
  return !skip.some(s => path.startsWith(`${s}/`))
}

const titleOf = (title: string | undefined, body: string, file: string) => title || body.match(/^\s*#\s+(.+)/m)?.[1]?.trim() || readableName(file)

/** A circle's roles, the roles inside them and their responsibilities, read from the second brain (one read per note in roles/) */
export async function loadRoles(folder: string, paths: string[], viewer: { isLead: boolean; inCircle: boolean }): Promise<CircleRole[]> {
  const notes = (await Promise.all(paths.slice(0, 120).map(async path => {
    const raw = await readFile(path)
    if (raw == null) return null
    const { meta, body } = parseGuide(raw)
    if (!mayReadGuide(meta.visibility, viewer)) return null
    const role = roleOf(path, folder)
    return role ? { path, meta, body, kind: kindOf(path, folder, meta), role } : null
  }))).filter((x): x is NonNullable<typeof x> => !!x)
  const roles = new Map<string, CircleRole & { order: string[]; hidden?: boolean }>()
  const roleFor = (key: string) => {
    if (!roles.has(key)) {
      const slug = key.split('/').pop()!
      roles.set(key, { path: null, key, slug, title: readableName(slug), summary: '', status: null, heldBy: [], subcircle: null, timeDaily: null, timeWeekly: null, roles: [], responsibilities: [], order: [] })
    }
    return roles.get(key)!
  }
  for (const n of notes.filter(n => n.kind === 'role')) {
    const parts = splitSections(n.body)
    Object.assign(roleFor(n.role), {
      path: n.path, title: titleOf(n.meta.title, n.body, n.role.split('/').pop()!), summary: summaryOf(parts.intro), status: n.meta.status ?? null,
      heldBy: n.meta.held_by ?? [], subcircle: n.meta.subcircle ?? null, timeDaily: n.meta.time_daily ?? null, timeWeekly: n.meta.time_weekly ?? null,
      order: linkedOrder(parts.sections.map(x => x.text).join('\n')),
    })
  }
  for (const n of notes.filter(n => n.kind === 'responsibility')) {
    const slug = n.path.split('/').pop()!.replace(/\.md$/i, '')
    const parts = splitSections(n.body)
    roleFor(n.role).responsibilities.push({
      path: n.path, slug, title: titleOf(n.meta.title, n.body, slug), summary: summaryOf(parts.intro, 160), heldBy: n.meta.held_by ?? [],
      timeDaily: n.meta.time_daily ?? null, timeWeekly: n.meta.time_weekly ?? null, when: n.meta.when ?? null,
    })
  }
  const byOrder = <T extends { slug: string; title: string }>(order: string[], xs: T[]) => {
    const at = (s: string) => { const i = order.indexOf(s); return i < 0 ? 999 : i }
    return xs.sort((a, b) => at(a.slug) - at(b.slug) || a.title.localeCompare(b.title))
  }
  // Roles inside a lead's go under it; a role inside one nobody may read (or that's missing) shows on its own
  for (const r of roles.values()) {
    const parent = r.key.includes('/') ? roles.get(r.key.split('/')[0]) : undefined
    if (parent?.path) { parent.roles.push(r); r.hidden = true }
  }
  const finish = (r: CircleRole & { order: string[] }): CircleRole => {
    const { order, ...rest } = r
    return { ...rest, roles: byOrder(order, r.roles).map(x => finish(x as CircleRole & { order: string[] })), responsibilities: byOrder(order, r.responsibilities) }
  }
  const size = (r: CircleRole): number => r.responsibilities.length + r.roles.reduce((n, x) => n + 1 + size(x), 0)
  return [...roles.values()].filter(r => !r.hidden && (r.path || r.responsibilities.length)).map(finish)
    // The biggest roles (usually the lead's) first
    .sort((a, b) => size(b) - size(a) || a.title.localeCompare(b.title))
}

export async function loadCircleExtras(supabase: SupabaseClient, opts: { signedIn: boolean; canReadGuides: boolean; peopleIds: string[]; openCircle: string | null }): Promise<CircleExtras> {
  const now = new Date().toISOString()
  const [av, tasks, events, meetings] = await Promise.all([
    opts.peopleIds.length ? supabase.from('user_profiles').select('id, avatar_url').in('id', opts.peopleIds) : Promise.resolve({ data: [] as any[] }),
    opts.signedIn
      ? supabase.from('deliverables').select('id, title, status, due_date, circle, assignee_id, assignee_name, project_id, team_id, projects(title, circle)').neq('status', 'done').order('due_date', { ascending: true, nullsFirst: false })
      : Promise.resolve({ data: [] as any[] }),
    supabase.from('events').select('id, title, starts_at, all_day, circle, location').not('circle', 'is', null).gte('starts_at', now).order('starts_at').limit(300),
    opts.signedIn
      ? supabase.from('meeting_transcripts').select('id, title, meeting_date, circle').not('circle', 'is', null).order('meeting_date', { ascending: false, nullsFirst: false }).limit(500)
      : Promise.resolve({ data: [] as any[] }),
  ])

  // Which meetings belong to a subcircle (v4.108.0), read on its own: a community without the column keeps its pages
  const teamOf = new Map<string, string>()
  if (opts.signedIn) {
    const { data, error } = await supabase.from('meeting_transcripts').select('id, team_id').not('team_id', 'is', null).limit(500)
    if (!error) for (const r of data ?? []) teamOf.set(r.id as string, r.team_id as string)
  }

  const avatars: Record<string, string> = {}
  for (const r of av.data ?? []) if (r.avatar_url) avatars[r.id] = r.avatar_url

  let guides: CircleGuide[] | null = null
  let roles: CircleRole[] | null = null
  let guideFolder: string | null = null
  if (opts.openCircle && opts.canReadGuides && secondBrainOn()) {
    guideFolder = await circleFolderOf(supabase, opts.openCircle)
    try {
      const folder = guideFolder
      const all = [...await listPaths()].filter(p => isGuidePath(p, folder))
      // Leads-only and circle-only notes stay hidden from the others, here as on the note's own page
      const { data: { user } } = await supabase.auth.getUser()
      const viewer = user ? await guideViewer(supabase, user.id, opts.openCircle) : { isLead: false, inCircle: false }
      roles = await loadRoles(folder, all.filter(p => roleOf(p, folder)), viewer)
      // The guides/ (or an older sops/) folder's README only lists the notes beside it, which show here anyway
      guides = all.filter(p => !roleOf(p, folder) && !/^(guides|sops)\/README\.md$/i.test(p.slice(folder.length + 1))).map(path => {
        const parts = path.slice(folder.length + 1).split('/')
        const file = parts.pop()!
        const kind = kindOf(path, folder)
        const other = !/^(guides|sops)$/i.test(parts[0] ?? '')
        if (!other) parts.shift()
        const group = parts.length ? readableName(parts[0]) : null
        const sub = parts.length > 1 ? parts.slice(1).map(readableName).join(' / ') : null
        // A topic's README is its introduction
        const name = /^README\.md$/i.test(file) ? `About ${group?.toLowerCase() ?? 'this circle'}` : readableName(file)
        return { path, name, group, sub, kind, other }
      }).sort((a, b) => GROUP_ORDER(a.group) - GROUP_ORDER(b.group) || (a.group ?? '').localeCompare(b.group ?? '') || Number(b.name.startsWith('About ')) - Number(a.name.startsWith('About ')) || (a.sub ?? '').localeCompare(b.sub ?? '') || a.name.localeCompare(b.name))
    } catch { guides = null; roles = null }
  }

  return {
    avatars,
    tasks: (tasks.data ?? []).map((d: any) => {
      const proj = Array.isArray(d.projects) ? d.projects[0] : d.projects
      return {
        id: d.id, title: d.title, status: d.status, due_date: d.due_date ?? null, circle: d.circle ?? proj?.circle ?? null,
        assignee_id: d.assignee_id ?? null, assignee_name: d.assignee_name ?? null, project_id: d.project_id ?? null, project_title: proj?.title ?? null, team_id: d.team_id ?? null,
      }
    }),
    upcoming: (events.data ?? []) as CircleEvent[],
    meetings: ((meetings.data ?? []) as CircleMeeting[]).map(m => ({ ...m, team_id: teamOf.get(m.id) ?? null })),
    guides,
    roles,
    guideFolder,
  }
}
