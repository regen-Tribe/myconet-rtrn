import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/core/lib/supabase/server'
import { isJoiningOrAbove } from '@/core/lib/roles'
import { loadCircleRows } from '@/core/lib/circles-server'
import { Button, Icon, Result } from '@/core/components/v4'
import { listPaths, readFile, secondBrainOn } from '@/modules/m18-meetings/lib/second-brain'
import { circleFolderOf, circleFolders, isGuidePath, loadRoles, readableName, type CircleRole } from '@/modules/m17-org/lib/circle-extras'
import { guideViewer, mayReadGuide } from '@/modules/m17-org/lib/guide-access'
import {
  KIND_ICON, KIND_LABEL, isListSection, joinSections, kindOf, noteHref, parentRole, parseGuide, roleOf, rolePath, splitSections,
} from '@/modules/m17-org/lib/guides'
import GuideText from '@/modules/m17-org/GuideText'
import ResponsibilityList, { roleRows } from '@/modules/m17-org/ResponsibilityList'
import '@/modules/m17-org/circles-v4.css'

/** The role with this key in the tree (a lead's role, or one inside it) */
const findRole = (roles: CircleRole[], key: string): CircleRole | undefined =>
  roles.find(r => r.key === key) ?? roles.flatMap(r => r.roles).find(r => r.key === key)

/**
 * One of a circle's roles, responsibilities or guides (v4.63.0; roles and responsibilities, editing in the portal): a note from the circle's
 * folder in the second brain, read through the portal so people don't need access to the repo. Joining members and
 * up read it; a note whose front matter says `visibility: circle` only the circle's people (and admins),
 * `visibility: leads` only its leads. A role shows its description first, who holds it and its time, then the roles
 * inside it (a lead's, each with its holder and time) and its responsibilities, then the rest of its note. A
 * responsibility shows its role, the time it takes, and its steps. The circle's leads, its subcircles' leads and
 * admins edit them here.
 */
export default async function CircleGuidePage({ searchParams }: { searchParams: Promise<{ c?: string; path?: string; saved?: string }> }) {
  const { c, path, saved } = await searchParams
  if (!c || !path || !secondBrainOn()) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(`/circles/guide?c=${c}&path=${path}`)}`)
  const me = await guideViewer(supabase, user.id, c)
  if (!isJoiningOrAbove(me.role)) notFound()

  const folder = await circleFolderOf(supabase, c)
  if (!isGuidePath(path, folder)) notFound()
  const [raw, paths, folders, rows] = await Promise.all([readFile(path), listPaths().catch(() => new Set<string>()), circleFolders(supabase), loadCircleRows(supabase)])
  if (raw == null) notFound()

  const { meta, body } = parseGuide(raw)
  if (!mayReadGuide(meta.visibility, me)) notFound()
  const kind = kindOf(path, folder, meta)
  const parts = splitSections(body)
  const linkTo = (target: string) => noteHref(target, path, paths, folders)
  const guideHref = (p: string) => `/circles/guide?c=${encodeURIComponent(c)}&path=${encodeURIComponent(p)}`
  const editHref = (q: string) => `/circles/guide/edit?c=${encodeURIComponent(c)}&${q}`

  // A role's roles (a lead's) and responsibilities, in the order its README lists them
  const role = roleOf(path, folder)
  const tree = kind === 'role' && role
    ? findRole(await loadRoles(folder, [...paths].filter(p => p.endsWith('.md') && roleOf(p, folder)?.split('/')[0] === role.split('/')[0]), me), role)
    : undefined
  const rowsHere = tree ? roleRows(tree, guideHref) : []
  const subRoles = tree?.roles.filter(r => r.path).length ?? 0

  // The role above: a responsibility's role, or the lead's role a role is part of
  const upKey = kind === 'responsibility' ? role ?? meta.role ?? null : kind === 'role' && role ? parentRole(role) : null
  const roleNote = upKey ? rolePath(folder, upKey) : null
  const upMeta = roleNote && paths.has(roleNote) ? parseGuide((await readFile(roleNote)) ?? '').meta : null
  const roleTitle = upMeta && mayReadGuide(upMeta.visibility, me) ? upMeta.title || readableName(upKey!.split('/').pop()!) : null

  const circle = rows.find(r => r.slug === c)
  const file = path.split('/').pop()!
  const name = meta.title || parts.h1 || (/^README\.md$/i.test(file) ? readableName(path.split('/').slice(-2, -1)[0] ?? 'Guide') : readableName(file))
  const repo = process.env.KNOWLEDGE_REPO
  const branch = process.env.KNOWLEDGE_BRANCH || 'main'
  const ghPath = path.split('/').map(encodeURIComponent).join('/')
  // The role's own text without its Roles and Responsibilities lists: the rows show those
  const restText = joinSections({ h1: null, intro: '', sections: parts.sections.filter(x => !(kind === 'role' && isListSection(x.title))) })
  const back = roleNote && roleTitle
    ? { href: guideHref(roleNote), label: roleTitle }
    : { href: `/circles?c=${encodeURIComponent(c)}&tab=guides`, label: `${circle ? `${circle.emoji ?? ''} ${circle.name}`.trim() : 'Circle'} · Roles & guides` }

  return (
    <div className="v4-page cv4">
      <Link href={back.href} className="v4-back"><Icon name="left" size={14} />{back.label}</Link>
      <header className="v4-ph">
        <div className="v4-ph__row"><div>
          <div className="v4-tags cv4-gap">
            <span className="v4-tag"><Icon name={KIND_ICON[kind]} size={14} />{KIND_LABEL[kind]}</span>
            {roleNote && roleTitle && <Link className="cv4-taglink" href={guideHref(roleNote)}><span className="v4-tag"><Icon name="badge" size={14} />{roleTitle}</span></Link>}
            {kind === 'role' && meta.subcircle && <span className="v4-tag"><Icon name="circles" size={14} />{meta.subcircle}</span>}
            {meta.visibility && meta.visibility !== 'members' && <span className="v4-tag"><Icon name="lock" size={14} />{meta.visibility === 'leads' ? 'Leads only' : 'Circle only'}</span>}
          </div>
          <h1 className="v4-ph__title">{name}</h1>
          {(meta.updated || meta.updated_by) && <p className="v4-ph__sub">Updated{meta.updated ? ` ${meta.updated}` : ''}{meta.updated_by ? ` by ${meta.updated_by}` : ''}</p>}
        </div>
        {me.isLead && <div className="v4-ph__actions"><Button variant="secondary" icon="pencil" href={editHref(`path=${encodeURIComponent(path)}`)}>Edit</Button></div>}
        </div>
      </header>
      {saved && <p className="cv4-gap" role="status"><Result tone="good">Saved in the second brain</Result></p>}

      {kind === 'role' && (
        <>
          {parts.intro && <div className="v4-card cv4-guide cv4-intro"><GuideText text={parts.intro} linkTo={linkTo} /></div>}
          <div className="v4-card cv4-rolefacts">
            <div><small>Held by</small><b>{meta.held_by?.length ? meta.held_by.join(', ') : meta.status === 'shared' ? 'Shared: see each role' : 'Nobody yet'}</b></div>
            {subRoles
              ? <>
                <div><small>Roles</small><b>{subRoles}</b></div>
                <div><small>Responsibilities</small><b>{tree!.responsibilities.length + tree!.roles.reduce((n, r) => n + r.responsibilities.length, 0)}</b></div>
              </>
              : <>
                <div><small>A day</small><b>{meta.time_daily || '—'}</b></div>
                <div><small>A week</small><b>{meta.time_weekly || '—'}</b></div>
              </>}
          </div>
          <section className="v4-mt">
            <h2 className="cv4-gtitle">{subRoles ? 'Roles and responsibilities' : 'Responsibilities'}</h2>
            {rowsHere.length
              ? <ResponsibilityList items={rowsHere} />
              : <p className="v4-hint">No responsibilities yet. Each one says what it is, the time it takes, and how to do it, step by step.</p>}
            {me.isLead && role && <p className="v4-mt cv4-actions">
              {/* Roles go one level deep: a role of its own can hold roles, a role inside a lead's can't */}
              {!parentRole(role) && <Button size="sm" variant="secondary" icon="plus" href={editHref(`kind=role&parent=${encodeURIComponent(role)}`)}>Role</Button>}
              <Button size="sm" variant="secondary" icon="plus" href={editHref(`kind=responsibility&role=${encodeURIComponent(role)}`)}>Responsibility</Button>
            </p>}
          </section>
          {restText.trim() && <article className="v4-card cv4-guide v4-mt"><GuideText text={restText} linkTo={linkTo} /></article>}
        </>
      )}

      {kind === 'responsibility' && (
        <>
          <div className="v4-card cv4-rolefacts">
            <div><small>Held by</small><b>{(meta.held_by?.length ? meta.held_by : upMeta?.held_by)?.join(', ') || 'Nobody yet'}</b></div>
            <div><small>A day</small><b>{meta.time_daily || '—'}</b></div>
            <div><small>A week</small><b>{meta.time_weekly || '—'}</b></div>
          </div>
          {meta.when && <p className="v4-hint cv4-gap cv4-when"><Icon name="clock" size={14} />{meta.when}</p>}
          <article className="v4-card cv4-guide"><GuideText text={joinSections({ h1: null, intro: parts.intro, sections: parts.sections })} linkTo={linkTo} /></article>
        </>
      )}

      {kind !== 'role' && kind !== 'responsibility' && (
        <article className="v4-card cv4-guide"><GuideText text={joinSections({ h1: null, intro: parts.intro, sections: parts.sections })} linkTo={linkTo} /></article>
      )}

      {repo && <p className="v4-hint v4-mt">
        <a href={`https://github.com/${repo}/blob/${encodeURIComponent(branch)}/${ghPath}`} target="_blank" rel="noreferrer">Open in the second brain ↗</a>
        {' · '}<a href={`https://github.com/${repo}/commits/${encodeURIComponent(branch)}/${ghPath}`} target="_blank" rel="noreferrer">Every change ↗</a>
      </p>}
    </div>
  )
}
