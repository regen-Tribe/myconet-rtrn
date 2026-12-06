'use client'
import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Icon } from '@/core/components/v4'
import {
  KIND_ICON, NEW_KINDS, ROLE_STATUS, VISIBILITY, isDoneSection, isListSection, isStepsSection, joinSections, parseGuide,
  splitSections, template, type GuideKind, type GuideVisibility,
} from './lib/guides'
import GuideText from './GuideText'

type Initial = {
  kind: GuideKind; title: string; body: string; visibility: GuideVisibility; subcircle: string; status: string; heldBy: string
  role: string; parent: string; timeDaily: string; timeWeekly: string; when: string
}

const sectionsText = (sections: { title: string; text: string }[]) => joinSections({ h1: null, intro: '', sections }).trim()

/**
 * The editor for a circle's roles, responsibilities and guides, one column, phone first. A **role**: the lead's role it's part of (if any), its
 * description (the overview people read first), its subcircle, status, holders and time a day and/or a week, and the
 * rest of its note (first week, handing over, who to ask); the roles inside it and its responsibilities are added one
 * by one and keep their lists. A **responsibility**: its role, what it is, the time it takes a day and/or a week,
 * when, its steps and what done looks like (whoever holds the role holds it). **Other guides**: one text.
 * Text can be brought in from a .md, .txt or .pdf file. Saving writes the note into the second brain.
 */
export default function GuideEditor({ circle, circleName, path, base, initial, subcircles, roles, leads }: {
  circle: string; circleName: string; path: string | null; base: string | null
  /** roles: every role a responsibility can go in (a lead's roles too); leads: the roles of their own a role can be part of */
  initial: Initial; subcircles: string[]; roles: { slug: string; name: string }[]; leads: { slug: string; name: string }[]
}) {
  const router = useRouter()
  // The note in parts: a new one starts from its template
  const start = useMemo(() => {
    const s = initial.body ? splitSections(initial.body) : template(initial.kind, initial.title)
    const pick = (f: (t: string) => boolean) => s.sections.find(x => f(x.title))
    const steps = pick(isStepsSection), done = pick(isDoneSection)
    const other = (skip: (t: string) => boolean) => sectionsText(s.sections.filter(x => !skip(x.title)))
    return {
      intro: s.intro, steps: steps?.text ?? '', stepsTitle: steps?.title ?? 'Steps', done: done?.text ?? '', doneTitle: done?.title ?? 'Done when',
      // A role's Roles and Responsibilities lists stay as they are: the portal adds to them one by one
      lists: s.sections.filter(x => isListSection(x.title)),
      roleMore: other(isListSection),
      respMore: other(t => isStepsSection(t) || isDoneSection(t)),
      order: s.sections.map(x => x.title),
    }
  }, [initial])
  // Sections stay where the note had them; new ones go at the end
  const inOrder = (xs: { title: string; text: string }[]) => {
    const at = (t: string) => { const i = start.order.indexOf(t); return i < 0 ? 999 : i }
    return xs.map((x, i) => ({ x, i })).sort((a, b) => at(a.x.title) - at(b.x.title) || a.i - b.i).map(({ x }) => x)
  }

  const [kind, setKind] = useState<GuideKind>(initial.kind)
  const [title, setTitle] = useState(initial.title)
  const [visibility, setVisibility] = useState<GuideVisibility>(initial.visibility)
  const [subcircle, setSubcircle] = useState(initial.subcircle)
  const [status, setStatus] = useState(initial.status || 'active')
  const [heldBy, setHeldBy] = useState(initial.heldBy)
  const [role, setRole] = useState(initial.role || roles[0]?.slug || '')
  const [parent, setParent] = useState(initial.parent)
  const [timeDaily, setTimeDaily] = useState(initial.timeDaily)
  const [timeWeekly, setTimeWeekly] = useState(initial.timeWeekly)
  const [when, setWhen] = useState(initial.when)
  const [intro, setIntro] = useState(start.intro)
  const [steps, setSteps] = useState(start.steps)
  const [done, setDone] = useState(start.done)
  const [roleMore, setRoleMore] = useState(start.roleMore)
  const [respMore, setRespMore] = useState(start.respMore)
  // A guide is one text, its heading included (as people wrote it)
  const [text, setText] = useState(initial.body || (path ? '' : `# ${initial.title || ''}\n\n`))
  const [topic, setTopic] = useState('')
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  function pickKind(k: GuideKind) {
    if (path) return
    // A new role starts with its usual parts; a responsibility with its steps
    if (k === 'role' && !roleMore.trim()) setRoleMore(sectionsText(template('role', title).sections))
    setKind(k)
  }

  /** The whole note, as it will be saved */
  function assembled(): string {
    if (kind === 'role') {
      const more = splitSections(roleMore)
      return joinSections({
        h1: title.trim(), intro: [intro.trim(), more.intro].filter(Boolean).join('\n\n'),
        sections: inOrder([...start.lists, ...more.sections]),
      })
    }
    if (kind === 'responsibility') {
      const more = splitSections(respMore)
      return joinSections({
        h1: title.trim(), intro: [intro.trim(), more.intro].filter(Boolean).join('\n\n'),
        sections: inOrder([{ title: start.stepsTitle, text: steps }, { title: start.doneTitle, text: done }, ...more.sections]),
      })
    }
    return text
  }

  async function bringIn(f: File) {
    setError(null)
    const name = f.name.toLowerCase()
    try {
      let got: string
      if (/\.(md|markdown|txt)$/.test(name)) {
        const { meta, body: b } = parseGuide(await f.text())
        got = b
        if (!title && meta.title) setTitle(meta.title)
      } else if (name.endsWith('.pdf')) {
        setReading('Reading the PDF…')
        const { extractPdfText } = await import('@/modules/m04-blueprint/lib/pdf-text')
        got = (await extractPdfText(f, (p, n) => setReading(`Reading page ${p} of ${n}…`))).replace(/^\[Page \d+\]\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
      } else {
        setError('Bring in a .md, .txt or .pdf file. From Google Docs: File › Download › Markdown (.md).')
        return
      }
      const h = got.match(/^\s*#\s+(.+)/m)?.[1]?.trim()
      if (!title) setTitle(h || f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '))
      const add = (cur: string) => (cur.trim() ? `${cur.replace(/\s*$/, '')}\n\n${got}` : got)
      if (kind === 'role') setRoleMore(add(roleMore))
      else if (kind === 'responsibility') setSteps(add(steps))
      else setText(add(text))
      setPreview(false)
    } catch (e) {
      setError(`Couldn’t read that file: ${(e as Error).message}`)
    } finally {
      setReading(null)
      if (file.current) file.current.value = ''
    }
  }

  async function save() {
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/circles/guides', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          circle, path, base, kind, title, body: assembled(), visibility, topic, role, parent,
          subcircle, status, held_by: heldBy.split(',').map(s => s.trim()).filter(Boolean), time_daily: timeDaily, time_weekly: timeWeekly, when,
        }),
      })
      const data = await res.json().catch(() => ({})) as { path?: string; error?: string }
      if (!res.ok || !data.path) { setError(data.error ?? 'It didn’t save. Try again.'); return }
      router.push(`/circles/guide?c=${encodeURIComponent(circle)}&path=${encodeURIComponent(data.path)}&saved=1`)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const kindInfo = NEW_KINDS.find(k => k.id === kind)
  const isRole = kind === 'role', isResp = kind === 'responsibility'
  const canSave = !busy && !!title.trim() && (isResp ? !!role && !!(intro.trim() || steps.trim()) : isRole ? !!(intro.trim() || roleMore.trim()) : !!text.trim())
  const md = <small className="v4-hint">Markdown: <code>- item</code>, <code>1. step</code>, <code>- [ ] to do</code>, <code>**bold**</code>, <code>[[other note]]</code>.</small>

  return (
    <div className="cv4-editor">
      {!path && (
        <fieldset className="v4-field cv4-kinds">
          <span>What is it?</span>
          <div className="cv4-kinds__row">
            {NEW_KINDS.map(k => (
              <label key={k.id} className={`cv4-kind${kind === k.id ? ' on' : ''}`}>
                <input type="radio" name="kind" checked={kind === k.id} onChange={() => pickKind(k.id)} />
                <Icon name={KIND_ICON[k.id]} size={18} />
                <b>{k.label}</b>
              </label>
            ))}
          </div>
          {kindInfo && <small className="v4-hint">{kindInfo.help}</small>}
        </fieldset>
      )}

      {isResp && (
        <label className="v4-field">
          <span>Part of the role</span>
          {path ? <input className="v4-input" value={roles.find(r => r.slug === role)?.name ?? role} disabled />
            : roles.length ? (
              <select className="v4-input" value={role} onChange={e => setRole(e.target.value)}>
                {roles.map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}
              </select>
            ) : <small className="v4-hint">This circle has no roles yet. Add the role first, then its responsibilities.</small>}
        </label>
      )}

      {isRole && (path ? !!parent : leads.length > 0) && (
        <label className="v4-field">
          <span>Part of</span>
          {path ? <input className="v4-input" value={leads.find(r => r.slug === parent)?.name ?? parent} disabled /> : (
            <select className="v4-input" value={parent} onChange={e => setParent(e.target.value)}>
              <option value="">Nothing: a role of its own</option>
              {leads.map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}
            </select>
          )}
          <small className="v4-hint">A lead’s role can be split into roles, like a circle into subcircles: each with its holder, its time and its responsibilities.</small>
        </label>
      )}

      <label className="v4-field">
        <span>{isRole ? 'Role' : isResp ? 'Responsibility' : 'Title'}</span>
        <input className="v4-input" value={title} onChange={e => setTitle(e.target.value)} placeholder={isRole ? (parent ? 'Stock and shopping' : 'Kitchen lead') : isResp ? 'Dinner check-in' : 'Food and sourcing'} maxLength={120} />
      </label>

      {(isRole || isResp) && (
        <label className="v4-field">
          <span>{isRole ? 'What the role looks after' : 'What it is'}</span>
          <textarea className="v4-input cv4-editor__short" value={intro} onChange={e => setIntro(e.target.value)} rows={4}
            placeholder={isRole ? (parent ? 'Knows what’s in the kitchen and what’s going bad, and keeps the one shopping list.' : 'Keeps the kitchen running: who cooks when, what’s in stock, and that everyone cooks safely.') : 'The lead’s one daily moment with the cooks: how many eat, what they cook, who has an allergy.'} />
          <small className="v4-hint">{isRole ? 'The overview people read first, at the top of the role.' : 'One or two sentences: what it looks after and why.'}</small>
        </label>
      )}

      {isRole && (
        <div className="cv4-editor__grid">
          {subcircles.length > 0 && (
            <label className="v4-field">
              <span>Subcircle <small>optional</small></span>
              <select className="v4-input" value={subcircle} onChange={e => setSubcircle(e.target.value)}>
                <option value="">The whole {circleName} circle</option>
                {subcircles.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          )}
          <div className="v4-field">
            <span>Status</span>
            <div className="v4-seg cv4-seg" role="radiogroup" aria-label="Status">
              {Object.entries(ROLE_STATUS).map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={status === id} className={status === id ? 'on' : ''} onClick={() => setStatus(id)}>{label}</button>)}
            </div>
            <small className="v4-hint">Shared: its roles are held by different people.</small>
          </div>
          <label className="v4-field">
            <span>Held by <small>names, with commas</small></span>
            <input className="v4-input" value={heldBy} onChange={e => setHeldBy(e.target.value)} placeholder={status === 'shared' ? 'Each role says' : 'Nobody yet'} />
          </label>
          <label className="v4-field">
            <span>Time a day <small>if it’s daily</small></span>
            <input className="v4-input" value={timeDaily} onChange={e => setTimeDaily(e.target.value)} placeholder="10 min" maxLength={60} />
          </label>
          <label className="v4-field">
            <span>Time a week <small>if it’s weekly</small></span>
            <input className="v4-input" value={timeWeekly} onChange={e => setTimeWeekly(e.target.value)} placeholder="1 hour" maxLength={60} />
          </label>
        </div>
      )}

      {isResp && (
        <>
          <div className="cv4-editor__grid">
            <label className="v4-field">
              <span>Time a day <small>if it’s daily</small></span>
              <input className="v4-input" value={timeDaily} onChange={e => setTimeDaily(e.target.value)} placeholder="10 min" maxLength={60} />
            </label>
            <label className="v4-field">
              <span>Time a week <small>if it’s weekly</small></span>
              <input className="v4-input" value={timeWeekly} onChange={e => setTimeWeekly(e.target.value)} placeholder="1 hour" maxLength={60} />
            </label>
          </div>
          <label className="v4-field">
            <span>When <small>optional</small></span>
            <input className="v4-input" value={when} onChange={e => setWhen(e.target.value)} placeholder="When the dinner team starts cooking" maxLength={160} />
          </label>
        </>
      )}

      <div className="v4-field">
        <div className="cv4-editor__bar">
          <span>{isRole ? 'The rest of the role' : isResp ? 'Steps' : 'Text'}</span>
          <span className="cv4-editor__tools">
            <Button size="sm" variant="secondary" icon={preview ? 'pencil' : 'eye'} onClick={() => setPreview(!preview)}>{preview ? 'Write' : 'Preview'}</Button>
            <Button size="sm" variant="secondary" icon="upload" onClick={() => file.current?.click()} disabled={!!reading}>Bring in a file</Button>
          </span>
          <input ref={file} type="file" accept=".md,.markdown,.txt,.pdf,text/markdown,text/plain,application/pdf" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void bringIn(f) }} />
        </div>
        {reading && <small className="v4-hint">{reading}</small>}
        {preview ? <div className="v4-card cv4-guide cv4-editor__preview"><GuideText text={assembled().replace(/^\s*#\s+.+\r?\n/, '')} /></div> : (
          <>
            {isRole && <>
              <textarea className="v4-input cv4-editor__text" value={roleMore} onChange={e => setRoleMore(e.target.value)} rows={16} spellCheck aria-label="The rest of the role" />
              <small className="v4-hint">The first week, handing over, who to ask, open questions, history. Its roles and responsibilities are added on their own, from the role’s page.</small>
            </>}
            {isResp && <>
              <label className="v4-field"><span className="cv4-editor__sub">Steps</span>
                <textarea className="v4-input cv4-editor__mid" value={steps} onChange={e => setSteps(e.target.value)} rows={10} spellCheck placeholder={'1. How many people eat tonight?\n2. What are you cooking?\n3. …'} /></label>
              <label className="v4-field"><span className="cv4-editor__sub">Done when</span>
                <textarea className="v4-input cv4-editor__short" value={done} onChange={e => setDone(e.target.value)} rows={3} spellCheck placeholder="- Enough food for everyone, allergens labelled" /></label>
              <label className="v4-field"><span className="cv4-editor__sub">More <small>optional: if something goes wrong, open questions</small></span>
                <textarea className="v4-input cv4-editor__short" value={respMore} onChange={e => setRespMore(e.target.value)} rows={5} spellCheck placeholder={'## If something goes wrong\n\n- …'} /></label>
            </>}
            {!isRole && !isResp && <textarea className="v4-input cv4-editor__text" value={text} onChange={e => setText(e.target.value)} rows={22} spellCheck aria-label="Text" />}
          </>
        )}
        {md}
      </div>

      {kind === 'guide' && !path && (
        <label className="v4-field">
          <span>Topic <small>optional, becomes a folder</small></span>
          <input className="v4-input" value={topic} onChange={e => setTopic(e.target.value)} placeholder="Recipes" maxLength={60} />
        </label>
      )}

      <div className="v4-field">
        <span>Who can read it</span>
        <div className="v4-seg cv4-seg" role="radiogroup" aria-label="Who can read it">
          {VISIBILITY.map(v => <button key={v.id} type="button" role="radio" aria-checked={visibility === v.id} title={v.help} className={visibility === v.id ? 'on' : ''} onClick={() => setVisibility(v.id)}>{v.id !== 'members' && <Icon name="lock" size={12} />}{v.label}</button>)}
        </div>
        <small className="v4-hint">{VISIBILITY.find(v => v.id === visibility)!.help}. Never put passwords or private details in a note.</small>
      </div>

      {error && <p className="cv4-editor__error" role="alert"><Icon name="alert" size={14} /> {error}</p>}
      <div className="cv4-editor__actions">
        <Button icon="check" onClick={save} disabled={!canSave}>{busy ? 'Saving…' : 'Save'}</Button>
        <Button variant="secondary" href={path ? `/circles/guide?c=${encodeURIComponent(circle)}&path=${encodeURIComponent(path)}` : `/circles?c=${encodeURIComponent(circle)}&tab=guides`}>Cancel</Button>
      </div>
    </div>
  )
}
