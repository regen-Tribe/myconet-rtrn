'use client'

/**
 * Bookings' Calendar, made clear (Sonia, 28 Nov: "the bookings - the way it is organized doesn't really make sense to
 * me with the filtering"): one simple filter row (month arrows · room type · Show requests · a legend in the status
 * colours), then a month with one row per bed, grouped by kind of room with free beds per night, bars in their
 * status's colour. A bar opens the person in the same side panel as People.
 */
import Link from 'next/link'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { STATUS_LABEL, STATUSES, type Status } from '../lib/stages'
import type { ContactRow } from './contacts-server'
import type { Ctx } from './ContactsTable'
import { PersonPanel } from './PersonPanel'
import { stc } from './status-ui'
import '../sheets.css'
import '../status.css'
import { fmtDate } from '@/core/lib/format'

export interface CalSeg { key: string; itemId: string; from: string; to: string; request: boolean; name: string; title: string; status: Status; stayId: string | null; rowKey: string | null }

/**
 * A bar that started before the dates on screen keeps its name in view (the name is sticky at the left edge, CSS);
 * when only a little of the bar shows, the name is narrowed to that part so it ends in "…" instead of losing its start
 */
function fitNames(box: HTMLElement | null) {
  const room = box?.querySelector<HTMLElement>('.mg-row--head .mg-room')
  if (!box || !room) return
  const edge = box.getBoundingClientRect().left + room.offsetWidth
  box.querySelectorAll<HTMLElement>('.mg-bar').forEach(bar => {
    const name = bar.firstElementChild as HTMLElement | null
    if (!name) return
    const r = bar.getBoundingClientRect()
    name.style.maxWidth = r.left < edge && r.right > edge ? `${Math.max(0, r.right - edge - 12)}px` : ''
  })
}

/** Under its group's heading a bed needs only its own part: "Male dorm – bed 3" → "Bed 3" (the full name is its title) */
function bedLabel(name: string) {
  const bed = /\s[–—-]\s*(bed\s*\d+.*)$/i.exec(name)?.[1]
  return bed ? bed[0].toUpperCase() + bed.slice(1) : name
}

export function CalendarBoard({ monthLabel, rangeLabel, prev, next, prevLabel, nextLabel, days, today, rooms, groups, segs, losing, rows, ctx }: {
  month?: string; monthLabel: string; rangeLabel: string; prev: string; next: string; prevLabel: string; nextLabel: string
  days: string[]; today: string; rooms: { id: string; name: string; group: string }[]; groups: string[]
  segs: CalSeg[]; losing: { key: string; name: string; dates: string; room: string; stayId: string | null }[]
  rows: ContactRow[]; ctx: Ctx
}) {
  const [group, setGroup] = useState('')
  const [requests, setRequests] = useState(true)
  const [open, setOpen] = useState<{ key: string; stayId: string | null } | null>(null)
  const shownSegs = useMemo(() => segs.filter(x => requests || !x.request), [segs, requests])
  const first = days[0]
  const col = (d: string) => Math.max(0, Math.min(days.length, Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000)))
  const on = (x: CalSeg, n: string) => x.from <= n && n < x.to
  const groupsHere = groups.filter(g => rooms.some(r => r.group === g) && (!group || g === group))
  const legend = STATUSES.filter(st => shownSegs.some(x => x.status === st))
  const free = (list: { id: string }[], n: string, withRequests: boolean) =>
    list.filter(r => !segs.some(x => x.itemId === r.id && on(x, n) && (withRequests || !x.request))).length
  const row = open ? rows.find(r => r.key === open.key) ?? null : null
  // The grid spans three months and scrolls sideways. On every month change it opens on today (a day back, to see who
  // just arrived) when today is in it, else on the 1st: the arrows keep the page mounted, so the old sideways position
  // would otherwise stay (December opened on 28 Dec)
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    const cell = box.querySelector<HTMLElement>('.mg-day.now')
    const room = box.querySelector<HTMLElement>('.mg-row--head .mg-room')
    box.scrollLeft = cell && room ? Math.max(0, cell.offsetLeft - room.offsetWidth - cell.offsetWidth) : 0
    fitNames(box)
  }, [first])
  useLayoutEffect(() => fitNames(scroller.current), [shownSegs, group])
  // Each bed's bars on as many lines as they need: a shared room (a bed for 2) or a request over a booking gets a
  // second line under the room, instead of a line with no room name running under the sticky room column
  const lanesOf = useMemo(() => {
    const out = new Map<string, { segs: { x: CalSeg; lane: number }[]; lines: number; shared: boolean }>()
    for (const r of rooms) {
      const mine = shownSegs.filter(x => x.itemId === r.id).sort((a, b) => Number(a.request) - Number(b.request) || a.from.localeCompare(b.from))
      const ends: string[] = []
      const segs = mine.map(x => {
        let lane = ends.findIndex(e => e <= x.from)
        if (lane < 0) { lane = ends.length; ends.push(x.to) } else ends[lane] = x.to
        return { x, lane }
      })
      const held = mine.filter(x => !x.request)
      out.set(r.id, { segs, lines: Math.max(1, ends.length), shared: held.some(a => held.some(b => a !== b && a.from < b.to && b.from < a.to)) })
    }
    return out
  }, [rooms, shownSegs])

  return (
    <div className="mg">
      <div className="mg-filters">
        <span className="mg-month">
          <Link className="ct-chip" href={`/admin/bookings?month=${prev}`} aria-label={`Previous month, ${prevLabel}`}>←</Link>
          <b>{monthLabel}</b>
          <Link className="ct-chip" href={`/admin/bookings?month=${next}`} aria-label={`Next month, ${nextLabel}`}>→</Link>
        </span>
        <label className="mg-f">Rooms <select className="v4-select" value={group} onChange={e => setGroup(e.target.value)}>
          <option value="">All</option>{groups.filter(g => rooms.some(r => r.group === g)).map(g => <option key={g}>{g}</option>)}
        </select></label>
        <label className="mg-f mg-toggle"><input type="checkbox" checked={requests} onChange={e => setRequests(e.target.checked)} /> Show requests</label>
        <span className="mg-legend" aria-label="Legend">
          {legend.map(st => <span key={st}><i className={`stc-dot ${stc(st)}`} aria-hidden="true" />{STATUS_LABEL[st]}</span>)}
          {requests && segs.some(x => x.request) && <span><i className="mg-key mg-key--request" aria-hidden="true" />?Name: a request, holds nothing</span>}
        </span>
      </div>

      <div className="sh-scroll" ref={scroller} onScroll={e => fitNames(e.currentTarget)} tabIndex={0} aria-label={`Beds night by night, ${rangeLabel}; scroll sideways for more dates`}>
        <div className="mg-grid" style={{ ['--days' as string]: days.length }}>
          <div className="mg-row mg-row--head">
            <span className="mg-room" />
            {days.map((d, i) => {
              const w = new Date(`${d}T12:00:00Z`).getUTCDay()
              const startsMonth = i > 0 && d.endsWith('-01')
              return <span key={d} className={`mg-day${w === 0 || w === 6 ? ' we' : ''}${d === today ? ' now' : ''}${startsMonth ? ' m1' : ''}`} style={{ gridColumn: i + 2 }}>
                {startsMonth && <em>{fmtDate(`${d}T12:00:00Z`, 'month', { timeZone: 'UTC' })}</em>}
                <small>{'SMTWTFS'[w]}</small>{Number(d.slice(8))}
              </span>
            })}
          </div>
          {groupsHere.map(g => {
            const list = rooms.filter(r => r.group === g)
            return (
              <div key={g} className="mg-block">
                <div className="mg-row mg-row--group">
                  <span className="mg-room"><span>{g} <small>{list.length} {list.length === 1 ? 'bed' : 'beds'} · available</small></span></span>
                  {days.map((d, i) => { const n = free(list, d, false); return <span key={d} className={`mg-n${n === 0 ? ' full' : ''}`} style={{ gridColumn: i + 2 }}>{n}</span> })}
                </div>
                {list.map(r => {
                  const { segs: placed, lines, shared } = lanesOf.get(r.id) ?? { segs: [], lines: 1, shared: false }
                  return (
                    <div key={r.id} className={`mg-row${lines > 1 ? ' mg-row--lines' : ''}`}>
                      <span className="mg-room" title={r.name} style={lines > 1 ? { gridRow: `1 / span ${lines}` } : undefined}>
                        <span>{bedLabel(r.name)}{lines > 1 && <small>{shared ? 'Shared' : `${lines} lines`}</small>}</span>
                      </span>
                      {placed.map(({ x, lane }) => {
                        const a = col(x.from), b = Math.max(a + 1, col(x.to))
                        const cls = `mg-bar ${stc(x.status)}${x.request ? ' mg-bar--ask' : ''}${x.from < first ? ' cut-l' : ''}${col(x.to) >= days.length && x.to > days[days.length - 1] ? ' cut-r' : ''}`
                        const style = { gridColumn: `${a + 2} / ${b + 2}`, gridRow: lane + 1 }
                        // The name stays in view at the left edge when the bar starts before the dates on screen
                        const label = <span className="mg-name">{x.request ? '?' : ''}{x.name}</span>
                        if (x.rowKey && rows.some(rr => rr.key === x.rowKey)) return <button key={x.key} type="button" className={cls} style={style} title={x.title} onClick={() => setOpen({ key: x.rowKey!, stayId: x.stayId })}>{label}</button>
                        return x.stayId ? <Link key={x.key} href={`/admin/stays/${x.stayId}`} className={cls} style={style} title={x.title}>{label}</Link> : <span key={x.key} className={cls} style={style} title={x.title}>{label}</span>
                      })}
                    </div>
                  )
                })}
              </div>
            )
          })}
          <div className="mg-row mg-row--sum">
            <span className="mg-room">Available beds{group ? `: ${group}` : ''}</span>
            {days.map((d, i) => <span key={d} className="mg-n" style={{ gridColumn: i + 2 }}>{free(rooms.filter(r => !group || r.group === group), d, false)}</span>)}
          </div>
          {requests && (
            <div className="mg-row mg-row--sum">
              <span className="mg-room">Available if requests book</span>
              {days.map((d, i) => <span key={d} className="mg-n" style={{ gridColumn: i + 2 }}>{free(rooms.filter(r => !group || r.group === group), d, true)}</span>)}
            </div>
          )}
        </div>
      </div>

      {requests && (
        <section className="ct-sec mg-lose">
          <h3 className="sty-h2">Requests that would lose their bed <span className="sty-n">{losing.length}</span></h3>
          {losing.length === 0 ? <p className="sty-quiet">None from {rangeLabel}: every request&apos;s bed is still available on its nights.</p> : (
            <ul>{losing.map(x => (
              <li key={x.key}>{x.stayId ? <Link href={`/admin/stays/${x.stayId}`}>{x.name}</Link> : x.name} · {x.dates} · {x.room}: the bed is booked on some of those nights. Offer another bed, or other dates.</li>
            ))}</ul>
          )}
        </section>
      )}
      {row && <PersonPanel r={row} ctx={ctx} stayId={open?.stayId ?? undefined} onClose={() => setOpen(null)} />}
    </div>
  )
}
