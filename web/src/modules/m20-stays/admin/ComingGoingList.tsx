'use client'

/**
 * Bookings › Arriving & leaving, drawn (the data is ComingGoing's dayRows). A name opens the person's side panel, as a
 * Calendar bar does; **Arrived** moves a stay that has started to On site, and the stay's log records it (the stage
 * trigger writes who and when). It's one tap on a phone, so it can be undone for a few seconds (back to the status it
 * had); later, the stay page's More has "Not arrived yet". Only admins see it: the database lets only them move a
 * booked stay (private.stays_guard).
 */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Icon, Result, Tag } from '@/core/components/v4'
import { createClient } from '@/core/lib/supabase/client'
import { addDays, day, telLink, waHello, whatsappLink } from '../lib/show'
import type { ContactRow } from './contacts-server'
import type { Ctx } from './ContactsTable'
import type { DayRow, dayRows } from './ComingGoing'
import type { Stage } from '../lib/stages'
import { PersonPanel } from './PersonPanel'

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const weekday = (d: string) => WEEKDAY[new Date(`${d}T00:00:00Z`).getUTCDay()]

/** How long Undo stays on screen after Arrived */
const UNDO_MS = 8000

function Row({ r, leaver, today, canOpen, canMove, onOpen, onArrived, busy, me }: {
  r: DayRow; me?: string | null; leaver: boolean; today: string; canOpen: boolean; canMove: boolean; onOpen: () => void; onArrived: () => void; busy: boolean
}) {
  const wa = r.noWhatsapp ? telLink(r.phone) : whatsappLink(r.phone, waHello({ guest: r.name.split(' ')[0], me }))
  const when = r.late ? 'Due' : r.date === today ? 'Today' : r.date === addDays(today, 1) ? 'Tomorrow' : weekday(r.date)
  // Arrived: on or after the arrival day, while the stay isn't On site yet
  const canArrive = canMove && !leaver && r.date <= today && r.stage !== 'on_site' && r.stage !== 'left'
  return (
    <li className={`cg-row${r.late ? ' cg-row--late' : ''}`}>
      <span className="cg-day"><small>{when}</small><b>{day(r.date)}</b></span>
      <span className="cg-main">
        {canOpen
          ? <button type="button" className="cg-open no-min-height" onClick={onOpen}>{r.name}</button>
          : <Link className="cg-open no-min-height" href={`/admin/stays/${r.stayId}`}>{r.name}</Link>}
        <small className="cg-meta">
          {r.late && <><b>Not marked arrived yet</b> · </>}
          {r.time && <><b>Arrives {r.time}</b> · </>}
          {[r.room ?? 'No room', r.nights ? `${r.nights} ${r.nights === 1 ? 'night' : 'nights'}` : null].filter(Boolean).join(' · ')}
          {!leaver && r.stage === 'on_site' && <> · <b>On site</b></>}
        </small>
        {(r.due || r.turnover !== undefined || r.stillShared || r.alsoOn || r.food.length > 0) && (
          <span className="cg-tags">
            {r.alsoOn && <Tag icon="calendar">{leaver ? 'Arrives' : 'Leaves'} {weekday(r.alsoOn)} {day(r.alsoOn)}</Tag>}
            {r.due && <Result tone="attention" icon={null}>{r.due} still to pay{leaver ? ' before they leave' : ''}</Result>}
            {r.turnover === true && <Result tone="attention" icon="bed">Next guest the same day</Result>}
            {r.turnover === false && r.room && <Tag icon="bed">Room available after</Tag>}
            {r.stillShared && <Tag icon="bed">Shared: the other guest stays on</Tag>}
            {r.food.map((f, i) => (
              <span key={i} className="cg-food">
                {f.diet && <Tag icon="bowl">{f.who ? `${f.who}: ` : ''}{f.diet}</Tag>}
                {f.allergies && <Result tone="attention">{f.who && !f.diet ? `${f.who}: ` : ''}{f.allergies}</Result>}
              </span>
            ))}
          </span>
        )}
      </span>
      <span className="cg-acts">
        {canArrive && (
          <button type="button" className="v4-btn v4-btn--primary v4-btn--sm cg-arrived" disabled={busy} onClick={onArrived}>
            <Icon name="check" size={14} /><span>Arrived</span>
          </button>
        )}
        {wa && (
          <a className="v4-btn v4-btn--secondary v4-btn--sm cg-wa" href={wa} target={r.noWhatsapp ? undefined : '_blank'} rel="noopener">
            <Icon name={r.noWhatsapp ? 'phone' : 'chat'} size={14} /><span>{r.noWhatsapp ? 'Call' : 'WhatsApp'}</span>
          </a>
        )}
      </span>
    </li>
  )
}

export function ComingGoingList({ rows, ready, today, people, ctx }: {
  rows: ReturnType<typeof dayRows>; ready: boolean; today: string; people: ContactRow[]; ctx: Ctx
}) {
  const router = useRouter()
  const [open, setOpen] = useState<{ key: string; stayId: string } | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  // The last Arrived, while it can still be undone: the stay and the status it had
  const [undo, setUndo] = useState<{ stayId: string; name: string; from: Stage } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const byKey = new Map(people.map(p => [p.key, p]))
  const panelRow = open ? byKey.get(open.key) ?? null : null

  async function arrived(r: DayRow) {
    setBusy(r.stayId); setError(''); setDone('')
    // The stage trigger writes the change in the stay's log, with who did it
    const { error: e } = await createClient().from('stays').update({ stage: 'on_site' }).eq('id', r.stayId)
    setBusy('')
    if (e) return setError(`That didn't save: ${e.message}`)
    setDone(`${r.name}: On site`)
    if (timer.current) clearTimeout(timer.current)
    setUndo({ stayId: r.stayId, name: r.name, from: r.stage })
    timer.current = setTimeout(() => setUndo(null), UNDO_MS)
    router.refresh()
  }

  async function undoArrived() {
    if (!undo) return
    const u = undo
    if (timer.current) clearTimeout(timer.current)
    setUndo(null); setBusy(u.stayId); setError('')
    // Back to the status it had; the log keeps both moves
    const { error: e } = await createClient().from('stays').update({ stage: u.from }).eq('id', u.stayId).eq('stage', 'on_site')
    setBusy('')
    if (e) return setError(`That didn't undo: ${e.message}`)
    setDone(`${u.name}: not arrived yet`)
    router.refresh()
  }

  const block = (title: string, list: DayRow[], n: number, leaver: boolean) => (
    <section className="sty-group">
      <h2 className="sty-h2">{title} <span className="sty-n">{n}</span></h2>
      {list.length === 0 ? <p className="sty-quiet">Nobody this week.</p> : (
        <ul className="cg-list">{list.map(r => (
          <Row key={`${title}-${r.stayId}`} r={r} leaver={leaver} today={today} busy={busy === r.stayId} canMove={ctx.access.admin} me={ctx.access.me}
            canOpen={!!r.rowKey && byKey.has(r.rowKey)} onOpen={() => r.rowKey && setOpen({ key: r.rowKey, stayId: r.stayId })}
            onArrived={() => void arrived(r)} />
        ))}</ul>
      )}
    </section>
  )
  return (
    <div className="sty-today">
      {!ready && <p className="sty-quiet"><Icon name="info" size={14} /> Diet and allergies show here once Edit profile asks for them.</p>}
      {error && <p className="ct-error" role="alert">{error}</p>}
      <p className="sr-only" role="status">{done}</p>
      {block('Arriving this week', rows.arriving, rows.people.arriving, false)}
      {block('Leaving this week', rows.leaving, rows.people.leaving, true)}
      {rows.people.total < rows.people.arriving + rows.people.leaving && (
        <p className="sty-quiet">Someone who comes and goes this week is in both lists; the tab counts each person once ({rows.people.total}).</p>
      )}
      {undo && (
        <div className="v4-toast cg-undo">
          <span><b className="cg-undo__who">{undo.name}</b> is On site</span>
          <button type="button" className="cg-undo__btn no-min-height" onClick={() => void undoArrived()}>Undo</button>
        </div>
      )}
      {panelRow && <PersonPanel r={panelRow} ctx={ctx} stayId={open?.stayId} onClose={() => setOpen(null)} />}
    </div>
  )
}
