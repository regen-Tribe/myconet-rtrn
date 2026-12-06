import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/core/lib/supabase/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { loadCircleRows } from '@/core/lib/circles-server'
import { listPaths, readFile, saveNote, secondBrainOn } from '@/modules/m18-meetings/lib/second-brain'
import { circleFolderOf, isGuidePath } from '@/modules/m17-org/lib/circle-extras'
import { guideViewer } from '@/modules/m17-org/lib/guide-access'
import {
  buildGuide, isResponsibilitiesSection, isRoleKey, isRolesSection, joinSections, kindOf, newGuidePath, parseGuide, roleOf, rolePath, splitSections,
  type GuideKind, type GuideMeta, type GuideVisibility,
} from '@/modules/m17-org/lib/guides'

const MAX = 200_000
const str = (v: unknown, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const strs = (v: unknown) => (Array.isArray(v) ? v.map(x => str(x, 120)).filter(Boolean).slice(0, 20) : [])
const KIND_WORD: Record<GuideKind, string> = { role: 'the role', responsibility: 'the responsibility', guide: 'the guide' }

/**
 * Saves one of a circle's roles, responsibilities or guides into the second brain (a new note, or an edit). Body:
 * { circle, path?, base?, kind, title, body, visibility, role?, parent?, subcircle?, status?, held_by?, time_daily?, time_weekly?, when?, topic? }.
 * A role is `roles/<role>/README.md`, or `roles/<lead>/<role>/README.md` inside a lead's role (`parent` names the lead's
 * for a new one); a responsibility is a note beside its role's README (`role` names the role for a new one). A new role
 * or responsibility is also linked from the README above it, so the second brain stays readable without the portal.
 * `base` is the note as the editor opened it: when the note changed since (someone wrote it in the second brain
 * or another tab), nothing is saved and the answer is 409 with the current note.
 */
export async function POST(req: NextRequest) {
  if (!secondBrainOn()) return NextResponse.json({ error: 'This community hasn’t connected its second brain.' }, { status: 400 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const b = await req.json().catch(() => null) as Record<string, unknown> | null
  const circle = str(b?.circle, 80)
  if (!b || !circle) return NextResponse.json({ error: 'Which circle?' }, { status: 400 })

  const me = await guideViewer(supabase, user.id, circle)
  if (!me.isLead) return NextResponse.json({ error: 'Only the circle’s leads, its subcircles’ leads and admins edit its roles and guides.' }, { status: 403 })

  const rows = await loadCircleRows(supabase)
  const c = rows.find(r => r.slug === circle)
  if (!c) return NextResponse.json({ error: 'No such circle.' }, { status: 404 })
  const folder = await circleFolderOf(supabase, circle)

  const title = str(b.title, 120)
  const body = typeof b.body === 'string' ? b.body.slice(0, MAX) : ''
  if (!title) return NextResponse.json({ error: 'Give it a title.' }, { status: 400 })
  if (!body.trim()) return NextResponse.json({ error: 'It’s empty.' }, { status: 400 })
  const visibility = (['members', 'circle', 'leads'].includes(str(b.visibility)) ? str(b.visibility) : 'members') as GuideVisibility

  let path = str(b.path, 400)
  const isNew = !path
  let meta: GuideMeta = { rest: [] }
  let kind: GuideKind
  let role: string | null = null
  let parent: string | null = null
  if (path) {
    if (!isGuidePath(path, folder)) return NextResponse.json({ error: 'That note isn’t one of this circle’s roles or guides.' }, { status: 400 })
    const current = await readFile(path)
    if (current == null) return NextResponse.json({ error: 'That note isn’t in the second brain any more.' }, { status: 404 })
    if (typeof b.base === 'string' && b.base !== current) {
      return NextResponse.json({ error: 'Someone changed this note since you opened it. Copy your text, reload, and add your changes again.', current }, { status: 409 })
    }
    meta = parseGuide(current).meta
    // What a note is doesn't change by editing it
    kind = kindOf(path, folder, meta)
    // Its folder says which role it belongs to (the front matter may be out of date after a move)
    role = kind === 'responsibility' ? (roleOf(path, folder) ?? meta.role ?? null) : null
  } else {
    kind = (['role', 'responsibility', 'guide'].includes(str(b.kind)) ? str(b.kind) : 'guide') as GuideKind
    const paths = await listPaths()
    if (kind === 'responsibility') {
      role = str(b.role, 120)
      if (!role || !isRoleKey(role) || !paths.has(rolePath(folder, role))) return NextResponse.json({ error: 'Pick the role this responsibility belongs to.' }, { status: 400 })
    }
    if (kind === 'role' && str(b.parent, 60)) {
      parent = str(b.parent, 60)
      // Roles go one level deep: inside a lead's role that is itself a role of its own
      if (parent.includes('/') || !isRoleKey(parent) || !paths.has(rolePath(folder, parent))) return NextResponse.json({ error: 'Pick the role this one is part of.' }, { status: 400 })
    }
    path = newGuidePath(folder, kind, title, { topic: str(b.topic, 60), role: role ?? undefined, parent: parent ?? undefined })
    if (!isGuidePath(path, folder) || (kind === 'responsibility' && /\/README\.md$/i.test(path))) return NextResponse.json({ error: 'That title can’t be a file name.' }, { status: 400 })
    const taken = kind === 'role' ? [...paths].some(p => p.startsWith(path.replace(/README\.md$/i, '')) || p === path.replace(/\/README\.md$/i, '.md')) : paths.has(path)
    if (taken) return NextResponse.json({ error: `There’s already a note called “${title}” here. Open it and edit it instead.` }, { status: 409 })
  }

  const isRole = kind === 'role'
  const isResp = kind === 'responsibility'
  const next: GuideMeta = {
    ...meta,
    title, type: kind, visibility,
    role: isResp ? role ?? undefined : meta.role,
    subcircle: isRole ? str(b.subcircle, 120) || undefined : meta.subcircle,
    status: isRole ? (['active', 'shared', 'vacant'].includes(str(b.status)) ? str(b.status) : 'active') : meta.status,
    // A role is held by people; its responsibilities go with it
    held_by: isRole ? strs(b.held_by) : meta.held_by,
    time_daily: isRole || isResp ? str(b.time_daily, 60) || undefined : meta.time_daily,
    time_weekly: isRole || isResp ? str(b.time_weekly, 60) || undefined : meta.time_weekly,
    when: isResp ? str(b.when, 160) || undefined : meta.when,
    updated: new Date().toISOString().slice(0, 10),
    updated_by: me.name,
  }
  // The portal writes the source the first time; a note people wrote keeps its own
  if (!next.rest.some(l => /^source:/.test(l))) next.rest = [...next.rest, 'source: myconet-portal']
  if (!next.rest.some(l => /^circle:/.test(l))) next.rest = [`circle: ${circle}`, ...next.rest]
  if (parent && !next.rest.some(l => /^part_of:/.test(l))) next.rest = [...next.rest, `part_of: ${parent}`]
  // A link back to the note in the portal, like a meeting note's `meeting:`
  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (appUrl && !next.rest.some(l => /^portal:/.test(l))) next.rest = [...next.rest, `portal: ${appUrl}/circles/guide?c=${encodeURIComponent(circle)}&path=${encodeURIComponent(path)}`]

  let url: string
  try {
    ;({ url } = await saveNote(path, buildGuide(next, body), `${c.name} › ${title}: ${isNew ? 'added' : 'edited'} by ${me.name} in the portal`))
  } catch (e) {
    return NextResponse.json({ error: `The second brain didn’t take it: ${(e as Error).message}` }, { status: 502 })
  }

  // A new role inside a lead's is linked from the lead's README under Roles, a new responsibility from its role's under
  // Responsibilities (people reading the second brain find them there). If that doesn't work the note is still saved;
  // the portal lists it either way.
  const above = isNew && isResp && role ? { key: role, isSection: isResponsibilitiesSection, heading: 'Responsibilities' }
    : isNew && isRole && parent ? { key: parent, isSection: isRolesSection, heading: 'Roles' } : null
  if (above) {
    const readmePath = rolePath(folder, above.key)
    try {
      const readme = await readFile(readmePath)
      if (readme != null) {
        const { meta: rm, body: rb } = parseGuide(readme)
        const parts = splitSections(rb)
        const sec = parts.sections.find(x => above.isSection(x.title))
        // Written like the links already there (Obsidian links may start with the vault's name)
        const prefix = (sec?.text ?? rb).match(new RegExp(`\\[\\[([^\\]|]*?/)?${folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`))?.[1] ?? ''
        const line = `- [[${prefix}${path.replace(/\.md$/i, '')}|${title}]]`
        if (sec) sec.text = `${sec.text.trim()}\n${line}`.trim()
        else parts.sections.splice(isResp ? parts.sections.findIndex(x => isRolesSection(x.title)) + 1 : 0, 0, { title: above.heading, text: line })
        await saveNote(readmePath, buildGuide(rm, joinSections(parts)), `${c.name} › ${rm.title || above.key}: links “${title}” (added by ${me.name} in the portal)`)
      }
    } catch { /* the note is saved; only the link is missing */ }
  }

  // Seen and undone: the commit is in the second brain's history; the log says who and what
  await createServiceClient().from('agent_actions').insert({
    actor: 'portal-guides', requested_by: user.id, action: isNew ? 'guide_add' : 'guide_edit',
    detail: { circle, path, kind, title, url, summary: `${isNew ? 'Added' : 'Edited'} ${KIND_WORD[kind]} “${title}” (${c.name})` },
  })
  return NextResponse.json({ path, url })
}
