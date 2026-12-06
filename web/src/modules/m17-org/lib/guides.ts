/**
 * A circle's roles and guides (client and server; the words are in LEXICON.md, Sonia 4 Dec 2026). Every one is a note
 * in the circle's folder of the second brain, so people and agents can write it there (Obsidian, Claude, GitHub) or in the portal, and both see
 * the same thing. A role is a set of responsibilities, like a circle has subcircles (agreed 28 Nov 2026):
 *
 *   <circle folder>/roles/<role>/README.md          a role: its description first, its holder and time, then (links)
 *                                                   its roles and its responsibilities, the first week, handing over
 *   <circle folder>/roles/<lead>/<role>/README.md   a role inside a lead's (Sonia, 4 Dec: "the responsibilities are
 *                                                   roles"), like a subcircle: description, holder, time a day / week
 *   <circle folder>/roles/…/<x>.md                  one of a role's responsibilities: what it is, when, about how
 *                                                   long, and its steps (its SOP: "steps" on screen)
 *   <circle folder>/<topic>/…md              a guide: for everyone who uses the circle's spaces or work, not
 *                                                   only a role's holder; grouped by its first folder
 *
 * The front matter says what the note is (`type: role | responsibility | guide`), who may read it (`visibility`),
 * for a role its `subcircle`, `status`, who holds it (`held_by`) and its time (`time_daily`, `time_weekly`),
 * and for a responsibility its `role`, time and `when`. Older notes still read: `roles/<role>.md` is a role, `team:` is the subcircle,
 * and `sops/<x>.md` or `type: sop` is a guide (there's no separate SOP: a responsibility's steps are its SOP). The
 * portal reads the notes, never a database copy, so the second brain stays the one place the knowledge lives.
 */

export type GuideKind = 'role' | 'responsibility' | 'guide'
export type GuideVisibility = 'members' | 'circle' | 'leads'

/** What a lead can start in the portal */
export const NEW_KINDS: { id: GuideKind; label: string; help: string }[] = [
  { id: 'role', label: 'Role', help: 'A role on its own, such as Kitchen lead, or one of a lead’s roles, such as Stock and shopping: what it looks after, who holds it and the time it takes. Its responsibilities are added one by one.' },
  { id: 'responsibility', label: 'Responsibility', help: 'One thing a role does, such as the dinner check-in: what it is, when, about how long, and how to do it, step by step.' },
  { id: 'guide', label: 'Guide', help: 'For everyone who uses the circle’s spaces or work, not only a role’s holder: house rules, how something works, references, plans.' },
]

export const KIND_LABEL: Record<GuideKind, string> = { role: 'Role', responsibility: 'Responsibility', guide: 'Guide' }
export const KIND_ICON = { role: 'badge', responsibility: 'list', guide: 'book' } as const

export const VISIBILITY: { id: GuideVisibility; label: string; help: string }[] = [
  { id: 'members', label: 'Members', help: 'Everyone who has joined' },
  { id: 'circle', label: 'This circle', help: 'The circle’s people and admins' },
  { id: 'leads', label: 'Leads only', help: 'The circle’s leads and admins' },
]

export const ROLE_STATUS: Record<string, string> = { active: 'Held', shared: 'Shared', vacant: 'Open' }

/** "Kitchen lead" → "kitchen-lead" (the note's file or folder name) */
export const slugify = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'note'

export interface GuideMeta {
  title?: string
  type?: GuideKind
  visibility?: GuideVisibility
  /** Role: the subcircle it belongs to (its name); older notes say `team:` */
  subcircle?: string
  /** Role: active · shared · vacant */
  status?: string
  /** Role or responsibility: who holds it now, as written */
  held_by?: string[]
  /** Responsibility: its role's folder name */
  role?: string
  /** Responsibility: about how long it takes, in words ("10 min", "1 hour, plus the trips") */
  time_daily?: string
  time_weekly?: string
  /** Responsibility: when it happens */
  when?: string
  updated?: string
  updated_by?: string
  /** Everything else in the front matter, kept as it was */
  rest: string[]
}

const unquote = (v: string) => v.trim().replace(/^["']|["']$/g, '')
const list = (v: string) => {
  const t = v.trim()
  if (!t) return []
  if (t.startsWith('[')) return t.slice(1, -1).split(',').map(unquote).filter(Boolean)
  return [unquote(t)].filter(Boolean)
}
const KNOWN = ['title', 'type', 'visibility', 'subcircle', 'team', 'status', 'held_by', 'role', 'time_daily', 'time_weekly', 'when', 'updated', 'updated_by'] as const
const KINDS: GuideKind[] = ['role', 'responsibility', 'guide']

/** Splits a note into its front matter and body. A YAML list under a key (`held_by:` then `- x`) is read too. */
export function parseGuide(raw: string): { meta: GuideMeta; body: string } {
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  const meta: GuideMeta = { rest: [] }
  if (!fm) return { meta, body: raw }
  const lines = fm[1].split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([A-Za-z_]+):\s*(.*)$/)
    const key = m?.[1] as typeof KNOWN[number] | undefined
    if (!m || !key || !(KNOWN as readonly string[]).includes(key)) { meta.rest.push(lines[i]); continue }
    let value = m[2]
    const items: string[] = []
    while (!value.trim() && i + 1 < lines.length && /^\s+-\s+/.test(lines[i + 1])) items.push(unquote(lines[++i].replace(/^\s+-\s+/, '')))
    if (key === 'held_by') meta.held_by = items.length ? items : list(value)
    else {
      value = unquote(items[0] ?? value)
      // An older SOP is a guide now; `team:` is what the subcircle was called
      if (key === 'type') meta.type = value === 'sop' ? 'guide' : KINDS.find(k => k === value)
      else if (key === 'team' || key === 'subcircle') meta.subcircle = meta.subcircle ?? (value || undefined)
      else if (key === 'visibility') meta.visibility = (['members', 'circle', 'leads'].includes(value.toLowerCase()) ? value.toLowerCase() : undefined) as GuideVisibility | undefined
      else meta[key] = value || undefined
    }
  }
  return { meta, body: raw.slice(fm[0].length) }
}

const yamlList = (xs: string[]) => `[${xs.map(x => JSON.stringify(x)).join(', ')}]`

/** The note again, front matter first. Keys the portal doesn't know stay as they were. */
export function buildGuide(meta: GuideMeta, body: string): string {
  const out = ['---']
  if (meta.title) out.push(`title: ${JSON.stringify(meta.title)}`)
  if (meta.type) out.push(`type: ${meta.type}`)
  out.push(...meta.rest.filter(l => l.trim()))
  if (meta.role) out.push(`role: ${meta.role}`)
  if (meta.visibility) out.push(`visibility: ${meta.visibility}`)
  if (meta.subcircle) out.push(`subcircle: ${JSON.stringify(meta.subcircle)}`)
  if (meta.status) out.push(`status: ${meta.status}`)
  if (meta.held_by?.length) out.push(`held_by: ${yamlList(meta.held_by)}`)
  if (meta.time_daily) out.push(`time_daily: ${JSON.stringify(meta.time_daily)}`)
  if (meta.time_weekly) out.push(`time_weekly: ${JSON.stringify(meta.time_weekly)}`)
  if (meta.when) out.push(`when: ${JSON.stringify(meta.when)}`)
  if (meta.updated) out.push(`updated: ${meta.updated}`)
  if (meta.updated_by) out.push(`updated_by: ${JSON.stringify(meta.updated_by)}`)
  out.push('---', '', '')
  return `${out.join('\n')}${body.replace(/^\s+/, '').replace(/\s*$/, '\n')}`
}

/**
 * A note's role, as its folder under `roles/`: `kitchen-lead`, or `kitchen-lead/stock-and-shopping` for a role
 * inside a lead's. A role's own README and its responsibilities give the same key; an older `roles/<x>.md` gives `x`.
 */
export function roleOf(path: string, folder: string): string | null {
  const parts = path.slice(folder.length + 1).split('/')
  if (parts[0] !== 'roles' || parts.length < 2) return null
  return parts.length === 2 ? parts[1].replace(/\.md$/i, '') : parts.slice(1, -1).join('/')
}

/** A role's key is one folder (a role of its own) or two (a role inside a lead's): at most two levels */
export const isRoleKey = (key: string) => /^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(key)
/** The lead's role a role is part of, if any */
export const parentRole = (key: string) => (key.includes('/') ? key.split('/')[0] : null)

/** Where a role's own note is (its README; an older role is one file) */
export const rolePath = (folder: string, role: string) => `${folder}/roles/${role}/README.md`
export const isRoleReadme = (path: string) => /\/roles\/.+\/README\.md$/i.test(path)

/** What kind a note is: its front matter, else its folder */
export function kindOf(path: string, folder: string, meta?: Pick<GuideMeta, 'type'>): GuideKind {
  if (meta?.type) return meta.type
  const parts = path.slice(folder.length + 1).split('/')
  if (parts[0] === 'roles') return parts.length === 2 || /^README\.md$/i.test(parts[parts.length - 1]) ? 'role' : 'responsibility'
  return 'guide'
}

/** Where a new note goes. A role goes inside `opts.parent` (a lead's role) when given; a responsibility in `opts.role`. */
export function newGuidePath(folder: string, kind: GuideKind, title: string, opts: { topic?: string; role?: string; parent?: string } = {}): string {
  if (kind === 'role') return rolePath(folder, [opts.parent, slugify(title)].filter(Boolean).join('/'))
  if (kind === 'responsibility') return `${folder}/roles/${opts.role}/${slugify(title)}.md`
  // A guide goes in the circle's guides/ folder (a topic is a folder inside it): only those show as guides on the tab
  return [folder, 'guides', opts.topic ? slugify(opts.topic) : '', `${slugify(title)}.md`].filter(Boolean).join('/')
}

/** A note's body in parts (an empty section is left out when it's joined again): its first heading, the text before the first `##` (its description), then each `##` section */
export interface Sections { h1: string | null; intro: string; sections: { title: string; text: string }[] }

export function splitSections(body: string): Sections {
  let rest = body.replace(/\r/g, '')
  const h = rest.match(/^\s*#\s+(.+)\n?/)
  if (h) rest = rest.slice(h[0].length)
  const parts = rest.split(/^##\s+(.+)$/m)
  const sections: Sections['sections'] = []
  for (let i = 1; i < parts.length; i += 2) sections.push({ title: parts[i].trim(), text: (parts[i + 1] ?? '').trim() })
  return { h1: h?.[1].trim() ?? null, intro: parts[0].trim(), sections }
}

export function joinSections(s: Sections): string {
  return [s.h1 ? `# ${s.h1}` : '', s.intro, ...s.sections.filter(x => x.text.trim()).map(x => `## ${x.title}\n\n${x.text.trim()}`)]
    .filter(Boolean).join('\n\n') + '\n'
}

const isSection = (title: string, ...names: string[]) => names.some(n => title.toLowerCase().startsWith(n))
export const isResponsibilitiesSection = (title: string) => isSection(title, 'responsibilities')
export const isRolesSection = (title: string) => /^roles\b/i.test(title.trim())
/** The sections the portal shows as lists of its own (a role's roles and responsibilities) */
export const isListSection = (title: string) => isResponsibilitiesSection(title) || isRolesSection(title)
export const isStepsSection = (title: string) => isSection(title, 'steps', 'how to do it', 'sop')
export const isDoneSection = (title: string) => isSection(title, 'done when')

/** A note's first paragraph as plain text, for a card */
export function summaryOf(text: string, max = 220): string {
  const para = text.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).find(p => p && !/^[>#|-]/.test(p) && !/^\d+\./.test(p)) ?? ''
  const plain = para.replace(/\[\[[^\]|]*\|([^\]]+)\]\]/g, '$1').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s*\*\(([^)]*)\)\*/g, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim()
  return plain.length > max ? `${plain.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : plain
}

/** The order a role's README lists its roles and responsibilities in (their file or folder names), to show them the same way */
export function linkedOrder(sectionText: string): string[] {
  const out: string[] = []
  for (const m of sectionText.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]|\]\(([^)#]+)\)/g)) {
    const segs = (m[1] ?? m[2] ?? '').trim().replace(/\.md$/i, '').split('/').filter(Boolean)
    // A role inside a lead's is linked by its README: its folder is the name
    const name = /^readme$/i.test(segs[segs.length - 1] ?? '') ? segs[segs.length - 2] : segs[segs.length - 1]
    if (name) out.push(name)
  }
  return out
}

/** "5 min" a day, "45 min" a week, as one line */
export function timeLine(m: Pick<GuideMeta, 'time_daily' | 'time_weekly'>): string | null {
  const t = [m.time_daily && `${m.time_daily} a day`, m.time_weekly && `${m.time_weekly} a week`].filter(Boolean)
  return t.length ? t.join(' · ') : null
}

/**
 * Where a link inside a note goes in the portal. `target` is a relative markdown link (`x.md`, `../x.md`) or an
 * Obsidian wikilink (`x`, `kitchen/roles/x`, `Protopia second brain/kitchen/roles/x`). A note in a circle's folder
 * opens as that circle's guide; anything else stays plain text (the second brain itself may be private).
 */
export function noteHref(target: string, from: string, paths: Iterable<string>, circles: { slug: string; folder: string }[]): string | null {
  const all = [...paths]
  const t = target.split('#')[0].trim()
  if (!t || /^[a-z]+:/i.test(t)) return null
  let path: string | undefined
  if (/\.md$/i.test(t) || t.includes('../') || t.startsWith('./')) {
    const parts = from.split('/').slice(0, -1)
    for (const seg of t.split('/')) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg) }
    const p = parts.join('/')
    path = all.find(x => x === p || x === `${p}.md`)
  }
  if (!path) {
    const name = t.replace(/\.md$/i, '').replace(/^\/+/, '')
    const here = from.split('/')[0]
    const hits = all.filter(x => x.endsWith('.md') && (x === `${name}.md` || `/${x}`.endsWith(`/${name}.md`)))
    path = hits.find(x => x.startsWith(`${here}/`)) ?? hits[0]
    // Obsidian links that start with the vault's name
    if (!path && name.includes('/')) return noteHref(name.split('/').slice(1).join('/'), from, all, circles)
  }
  if (!path) return null
  const c = circles.filter(x => path!.startsWith(`${x.folder}/`)).sort((a, b) => b.folder.length - a.folder.length)[0]
  return c ? `/circles/guide?c=${encodeURIComponent(c.slug)}&path=${encodeURIComponent(path)}` : null
}

/** The first text of a new note, so every role and responsibility has the same parts */
export function template(kind: GuideKind, title: string): Sections {
  if (kind === 'role') return {
    h1: title, intro: '',
    sections: [
      { title: 'Your first week', text: '- [ ] Read this note, and every role and responsibility above\n- [ ] Shadow the person who held the role, or someone in the circle\n- [ ] Meet the circle’s lead and agree how you’ll check in' },
      { title: 'Handing over', text: 'Before you leave the role:\n- [ ] Update its notes: the steps, the time it really takes, what you learned\n- [ ] Walk the next person through it\n- [ ] Change **Held by**' },
      { title: 'Who to ask', text: '' },
      { title: 'Open questions', text: '' },
      { title: 'History', text: `- ${new Date().toISOString().slice(0, 10)}: role started` },
    ],
  }
  if (kind === 'responsibility') return { h1: title, intro: '', sections: [{ title: 'Steps', text: '' }, { title: 'Done when', text: '' }] }
  return { h1: title, intro: '', sections: [] }
}
