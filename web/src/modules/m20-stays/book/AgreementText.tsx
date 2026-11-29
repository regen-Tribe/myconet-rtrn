'use client'

/**
 * The agreements' text on Finish booking (lib/agreements.ts reads and fills it): each section folded to its title,
 * "Open all" for the whole text, a two-column table (the stay's summary) as a card. Only the little markdown the
 * notes use is understood: paragraphs, "- " lists, tables, **bold**, *italic*, `code` and [links](https://…).
 * Everything is rendered as text, never as HTML.
 */
import { Fragment, useState, type ReactNode } from 'react'
import { Icon } from '@/core/components/v4'
import type { AgreementDoc, AgreementSection } from '../lib/agreements'
import '../agreements.css'

/** Title (none when `label` is empty: the screen's title says it), version, and "Draft" while the note says status: draft */
export function DocHead({ doc, label }: { doc: AgreementDoc; label?: string }) {
  return (
    <p className="ag-head">
      <Icon name="file" size={16} />{label !== '' && <b>{label ?? doc.title}</b>}
      {doc.version && <span>Version {doc.version}</span>}
      {doc.draft && <span className="ag-draft">Draft</span>}
    </p>
  )
}

/** "Our values" as cards. On a phone (under 480px) one column, each value its title and first sentence, the rest
 *  behind "More" (the coordinator's 375px check, 28 Nov: twelve cards in two narrow columns were a long, cramped
 *  scroll); wider, every card shows its whole text and "More" is hidden. */
export function ValueCards({ values }: { values: { title: string; description: string | null }[] }) {
  return <div className="ag-values">{values.map(val => <ValueCard key={val.title} title={val.title} text={val.description ?? ''} />)}</div>
}

function ValueCard({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false)
  const m = text.trim().match(/^(.+?[.!?])\s+(\S[\s\S]*)$/)
  const [first, rest] = m ? [m[1], m[2]] : [text.trim(), '']
  return (
    // On a phone the whole card opens it too (a bigger target than the word); the button is what keyboards reach
    <div className={`ag-value${open ? ' open' : ''}`} onClick={e => { if (rest && !(e.target as HTMLElement).closest('button') && matchMedia('(max-width: 479px)').matches) setOpen(o => !o) }}>
      <b>{title}</b>
      {first && <span>{first}{rest && <span className="ag-value__rest"> {rest}</span>}
        {rest && <> <button type="button" className="ag-value__more no-min-height" aria-expanded={open} aria-label={`${open ? 'Less' : 'More'} about ${title}`} onClick={() => setOpen(o => !o)}>{open ? 'Less' : 'More'}</button></>}</span>}
    </div>
  )
}

/** Sections folded to their titles; a section holding a table (the stay's summary) shows open, as a card */
export function Folds({ parts, open: openFirst = false }: { parts: { title: string; sections: AgreementSection[] }[]; open?: boolean }) {
  const all = parts.flatMap(p => p.sections.filter(s => !isCard(s.md)).map(s => `${p.title}/${s.title}`))
  const [open, setOpen] = useState<Set<string>>(() => new Set(openFirst ? all : []))
  const everything = open.size >= all.length
  const toggle = (k: string) => setOpen(o => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n })
  return (
    <div className="ag-doc">
      {all.length > 1 && (
        <button type="button" className="ag-all" onClick={() => setOpen(everything ? new Set() : new Set(all))}>
          {everything ? 'Close all' : 'Open all'}
        </button>
      )}
      <div className="ag-parts">
        {parts.map(p => (
          <section key={p.title} className="ag-part">
            {p.title && <h3>{p.title}</h3>}
            {[...p.sections.filter(s => isCard(s.md)), ...p.sections.filter(s => !isCard(s.md))].map(s => {
              const k = `${p.title}/${s.title}`
              if (isCard(s.md)) return <div key={k} className="ag-card"><Md md={s.md} /></div>
              const isOpen = open.has(k)
              return (
                <div key={k} className={`ag-sec${isOpen ? ' open' : ''}`}>
                  <button type="button" aria-expanded={isOpen} onClick={() => toggle(k)}>
                    <span>{s.title}</span><Icon name={isOpen ? 'up' : 'down'} size={16} />
                  </button>
                  {isOpen && <div className="ag-body"><Md md={s.md} /></div>}
                </div>
              )
            })}
          </section>
        ))}
      </div>
    </div>
  )
}

const isCard = (md: string) => /^\|\s*\|\s*\|\s*$/m.test(md)
/** A table's |---|---| line (an empty header row, | | |, is not one) */
const SEPARATOR = /^\|(\s*:?-+:?\s*\|)+\s*$/

/** The notes' markdown, as React elements */
export function Md({ md }: { md: string }) {
  const out: ReactNode[] = []
  const lines = md.split('\n')
  for (let i = 0; i < lines.length;) {
    const l = lines[i]
    if (!l.trim()) { i++; continue }
    if (l.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].startsWith('|')) {
        if (!SEPARATOR.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split('|').map(c => c.trim()))
        i++
      }
      out.push(<Table key={i} rows={rows} />)
      continue
    }
    if (/^\s*- /.test(l)) {
      const items: string[] = []
      while (i < lines.length && /^\s*- /.test(lines[i])) { items.push(lines[i].replace(/^\s*- /, '')); i++ }
      out.push(<ul key={i}>{items.map((t, n) => <li key={n}><Inline text={t} /></li>)}</ul>)
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !lines[i].startsWith('|') && !/^\s*- /.test(lines[i])) { para.push(lines[i]); i++ }
    out.push(<p key={i}><Inline text={para.join(' ')} /></p>)
  }
  return <>{out}</>
}

/** A two-column table with an empty header is a list of facts (the stay's summary); anything wider is a table */
function Table({ rows }: { rows: string[][] }) {
  const [head, ...body] = rows
  if (head && head.length === 2 && !head[0] && !head[1]) {
    return (
      <div className="sb-check">
        {body.map((r, n) => <div key={n} className="sb-line"><span><small>{r[0]}</small><b><Inline text={r[1] ?? ''} /></b></span></div>)}
      </div>
    )
  }
  return (
    <div className="ag-table">
      <table>
        {head && <thead><tr>{head.map((c, n) => <th key={n}><Inline text={c} /></th>)}</tr></thead>}
        <tbody>{body.map((r, n) => <tr key={n}>{r.map((c, m) => <td key={m}><Inline text={c} /></td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/** **bold**, *italic*, `code` and [text](https://…) inside a line */
function Inline({ text }: { text: string }) {
  const out: ReactNode[] = []
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[1] !== undefined) out.push(<strong key={m.index}>{m[1]}</strong>)
    else if (m[2] !== undefined) out.push(<em key={m.index}>{m[2]}</em>)
    else if (m[3] !== undefined) out.push(<span key={m.index}>{m[3]}</span>)
    else out.push(<a key={m.index} href={m[5]} target="_blank" rel="noopener noreferrer">{m[4]}</a>)
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return <>{out.map((x, n) => <Fragment key={n}>{x}</Fragment>)}</>
}
