'use client'

/**
 * Contacts as the team's sheet (Sonia, 28 Nov: "let's try to match the files the team is already using"): one row per person,
 * the sheet's columns, each one switched on or off, with "Sheet view" putting back its order. The guest type can be set here
 * (the team's own field, stay_staff.guest_type; empty = worked out from nights and hours). Download as CSV and Copy
 * for Google Sheets give the Contacts tab's columns in its order, so both can run side by side.
 */
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useHydrated, useMedia, useStored } from '../lib/stored'
import { Icon } from '@/core/components/v4'
import { createClient } from '@/core/lib/supabase/client'
import '../sheets.css'
import { GUEST_TYPES, GUEST_TYPE_LABEL, type GuestType } from '../lib/guest-type'
import { STATUS_LABEL, type Status } from '../lib/stages'
import { ACTION_ORDER, NO_WORK_TRADE, rowStatus, stc } from './status-ui'
import { PresenceBadge } from './PresenceBadge'
import type { StayAccess } from '../lib/types'
import { nextAction } from './next-action'
import { StatusPill } from './StatusPill'
import { day, dayY, money } from '../lib/show'
import { showPhone } from '../book/PhoneField'
import { STAY_SETTINGS } from '../lib/config'
import { workTradeLength } from '../lib/work-trade'
import type { ContactRow } from './contacts-server'
import { fmtDate } from '@/core/lib/format'

export type Col = 'code' | 'type' | 'arrival' | 'departure' | 'days' | 'nights' | 'total' | 'paid' | 'toBePaid' | 'room' | 'roomType'
  | 'gender' | 'source' | 'email' | 'phone' | 'payMethod' | 'status' | 'action' | 'nextStep' | 'hours' | 'food'
export const COL_LABEL: Record<Col, string> = {
  code: 'Code', type: 'Type', arrival: 'Arrival', departure: 'Departure', days: 'Days', nights: 'Nights', total: 'Total',
  paid: 'Paid', toBePaid: 'To be paid', room: 'Room', roomType: 'Room type', gender: 'Gender', source: 'Source',
  email: 'Email', phone: 'Phone', payMethod: 'Payment method', status: 'Status', action: 'Next action', nextStep: 'Next step',
  hours: 'Hours a week', food: 'Food',
}
const ALL: Col[] = ['status', 'action', ...(Object.keys(COL_LABEL) as Col[]).filter(c => c !== 'status' && c !== 'action')]
/** Its order (the Contacts tab of the team's CRM sheet), with the hours and food the team sheet's Contributions tab kept */
const SHEET_VIEW: Col[] = ['status', 'action', 'code', 'type', 'arrival', 'departure', 'days', 'nights', 'total', 'paid', 'toBePaid', 'roomType', 'gender', 'source', 'email', 'phone', 'payMethod', 'hours', 'food']
/** What the team needs first, on one screen (Sonia, 28 Nov: "are the most important actions outlined?"): the status
 *  and the one action, when, what kind of stay and its hours, then what's still to pay; the rest scrolls */
const DEFAULT_VIEW: Col[] = ['status', 'action', 'arrival', 'departure', 'type', 'hours', 'toBePaid', 'food', 'nights', 'roomType', 'code', 'total', 'paid', 'source', 'phone', 'email']
const NUM: Col[] = ['days', 'nights', 'total', 'paid', 'toBePaid', 'hours', 'food']
/** v2: the hours and food columns came in, and the default order changed; a saved v1 list would hide them */
const KEY = 'stays-sheet-columns-v2'

function parseCols(v: string | null): Col[] {
  try {
    const saved = JSON.parse(v ?? 'null') as Col[] | null
    if (Array.isArray(saved) && saved.every(c => ALL.includes(c))) return saved
  } catch { /* not ours */ }
  return DEFAULT_VIEW
}

const FOOD_DAY_TEXT = `$${STAY_SETTINGS?.food.perDay ?? 0}`
const WORK_TRADE_HOURS = STAY_SETTINGS?.food.fromHours ?? 20

/**
 * The one next action, only when there is one (Sonia, 28 Nov: "are the most important actions outlined?"): due now is
 * a filled button, a real step that can wait is an outlined one, and a row with nothing to do says when they come or
 * go instead of a "Set a next step" or "Open" on every row (the whole row opens the person anyway).
 */
function ActionCell({ r, access, today, onOpen }: { r: ContactRow; access: StayAccess; today: string; onOpen?: (r: ContactRow) => void }) {
  if (!r.stay) return <span className="sh-none">–</span>
  const a = nextAction(r, { access, today })
  // A due Open (Dates over: did they come?) is a button too
  const idle = (a.key === 'open' && !a.now) || (a.key === 'next' && !r.nextStep && !a.now)
  if (!idle) return <button type="button" className={`sh-act${a.now ? ' now' : ''}`} onClick={() => onOpen?.(r)}>{a.label}</button>
  // Marked On site by the team: the stay's dates aren't what keeps them here
  if (r.presence?.kind === 'on_site' && !['on_site', 'arrived_unconfirmed'].includes(r.stay.status)) return <span className="sh-when">Marked On site</span>
  return <span className="sh-when">{when(r.stay, today)}</span>
}

/**
 * Hours a week "not recorded" is a warning only where hours matter: an open stay the team counts as a volunteer (the
 * review of 9 Dec: every stay added by hand, Booked before included, showed it in orange)
 */
const hoursMissing = (r: ContactRow) => !!r.stay && r.sheet?.guestType === 'volunteer' && !['left', 'not_coming', 'declined'].includes(r.stay.status)

/** "Arrives in 5 days", "Leaves tomorrow", "Left 28 Nov": what a row with nothing to do needs you to know */
function when(s: NonNullable<ContactRow['stay']>, today: string): string {
  const daysTo = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
  const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`)
  if (['not_coming', 'declined'].includes(s.status)) return ''
  if (s.checkIn && daysTo(s.checkIn) >= 0) return `Arrives ${inDays(daysTo(s.checkIn))}`
  // "Left" only for someone who was here: a request whose dates passed never came (the review of 9 Dec)
  if (s.stage === 'left') return s.checkOut ? `Left ${day(s.checkOut)}` : 'Left'
  if (s.checkOut && daysTo(s.checkOut) >= 0) return s.stage === 'on_site' ? `Leaves ${inDays(daysTo(s.checkOut))}` : `Until ${day(s.checkOut)}`
  if (s.checkOut) return 'Dates passed'
  return ''
}

const amount = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(Math.round(n * 100) / 100))
/** On screen with its currency ("$911.55"); the export keeps plain numbers for the sheet */
const cash = (n: number | null | undefined, currency: string | undefined, forExport: boolean) => (forExport ? amount(n) : n === null || n === undefined ? '' : money(n, currency))

/** One cell's value, as text (what the sheet and the export show) */
export function cell(r: ContactRow, c: Col, forExport = false): string {
  const s = r.stay, x = r.sheet
  switch (c) {
    case 'code': return s?.ref ?? ''
    case 'type': return x?.guestTypeLabel ?? ''
    case 'arrival': return s?.checkIn ? (forExport ? s.checkIn : dayY(s.checkIn)) : ''
    case 'departure': return s?.checkOut ? (forExport ? s.checkOut : dayY(s.checkOut)) : ''
    case 'days': return x?.days?.toString() ?? ''
    case 'nights': return x?.nights?.toString() ?? ''
    case 'total': return cash(s?.total, s?.currency, forExport)
    // Booked before: blank like To be paid (the money is in the team's sheet), not "$0"
    case 'paid': return s && !x?.elsewhere ? cash(x?.paid, s.currency, forExport) : ''
    case 'toBePaid': return cash(x?.toBePaid, s?.currency, forExport)
    case 'room': return s?.room ?? (s?.application ? 'Apprentice application' : '')
    case 'roomType': return x?.roomType ?? ''
    case 'gender': return x?.gender ?? ''
    case 'source': return r.cameFrom ?? ''
    case 'email': return r.email ?? ''
    // On screen grouped like the booking form ("+506 6000 1234"); the export keeps the plain number
    case 'phone': return r.phone ? (forExport ? r.phone : showPhone(r.phone)) : ''
    case 'payMethod': return x?.payMethod ?? ''
    case 'hours': return x?.hours ? String(x.hours) : ''
    case 'food': return x?.food !== null && x?.food !== undefined ? cash(x.food, s?.currency, forExport) : ''
    case 'status': return s ? STATUS_LABEL[s.status] : ''
    case 'action': return ''
    case 'nextStep': return r.nextStep ?? ''
  }
}

/** The team sheet's Contacts tab, column for column: number, name (to confirm with the hospitality lead: the note of the columns didn't list
 *  it), code, guest type or event, arrival, departure, days, nights, total, paid, to be paid, accommodation, gender,
 *  source, email, phone, payment method */
const EXPORT: { head: string; col: Col | 'n' | 'name' }[] = [
  { head: 'Number', col: 'n' }, { head: 'Name', col: 'name' }, { head: 'Code', col: 'code' }, { head: 'Guest type or event', col: 'type' },
  { head: 'Arrival', col: 'arrival' }, { head: 'Departure', col: 'departure' }, { head: 'Days', col: 'days' },
  { head: 'Nights', col: 'nights' }, { head: 'Total', col: 'total' }, { head: 'Paid', col: 'paid' },
  { head: 'To be paid', col: 'toBePaid' }, { head: 'Accommodation', col: 'roomType' }, { head: 'Gender', col: 'gender' },
  { head: 'Source', col: 'source' }, { head: 'Email', col: 'email' }, { head: 'Phone', col: 'phone' },
  { head: 'Payment method', col: 'payMethod' }, { head: 'Hours a week', col: 'hours' }, { head: 'Food', col: 'food' },
]
function table(rows: ContactRow[]): string[][] {
  const withStay = rows.filter(r => r.stay)
  return [EXPORT.map(e => e.head), ...withStay.map((r, i) => EXPORT.map(e => (e.col === 'n' ? String(i + 1) : e.col === 'name' ? r.name : cell(r, e.col, true))))]
}
const csv = (t: string[][]) => t.map(row => row.map(v => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n')
const tsv = (t: string[][]) => t.map(row => row.map(v => v.replace(/[\t\n]/g, ' ')).join('\t')).join('\n')

/** Default column widths in px; dragging a header's edge changes them, remembered on this device */
const WIDTH: Record<Col | 'name', number> = {
  name: 210, status: 170, action: 190, code: 112, type: 150, arrival: 108, departure: 112, days: 68, nights: 84, total: 84, paid: 80,
  toBePaid: 188, room: 170, roomType: 128, gender: 72, source: 140, email: 200, phone: 140, payMethod: 120, nextStep: 180,
  hours: 116, food: 88,
}
export type GroupBy = '' | 'status' | 'type' | 'month'
const monthOf = (d: string | null | undefined) => (d ? fmtDate(`${d.slice(0, 7)}-01T12:00:00Z`, 'monthLongYear', { timeZone: 'UTC' }) : 'No dates')

/**
 * Contacts as a grid, like Airtable (Sonia, 28 Nov: "the database should also look much nicer like airtable"): sticky
 * header and first column, thin lines, compact rows, avatars, status and type as pills, columns you can hide and
 * widen (remembered), groups. Clicking a row opens the person in the side panel.
 */
export function SheetTable({ rows, canSet, access, today, onOpen, groupBy = '' }: {
  rows: ContactRow[]; canSet: boolean; access: StayAccess; today: string; onOpen?: (r: ContactRow) => void; groupBy?: GroupBy
}) {
  const router = useRouter()
  const [stored, store] = useStored(KEY)
  const cols = parseCols(stored)
  const [widthsStored, storeWidths] = useStored('stays-sheet-widths')
  const widths = (() => { try { return { ...WIDTH, ...(JSON.parse(widthsStored ?? '{}') as Partial<typeof WIDTH>) } } catch { return WIDTH } })()
  const [picking, setPicking] = useState(false)
  const [note, setNote] = useState('')
  // Type is changed on purpose: a pill you click, then a list (a live list on every row changed by accident)
  const [typing, setTyping] = useState('')
  // Admins set hours a week right in the grid (Sonia, 9 Dec: hours are added from the admin panel); the stay's log says so
  const [houring, setHouring] = useState('')
  // On a phone the table area is ~343px: only the name stays pinned, narrower, so the other columns can be seen
  const phone = useMedia('(max-width: 600px)')
  // Saved columns and widths are only known in the browser: draw the grid once they are, not the defaults first
  const hydrated = useHydrated()
  const keep = (next: Col[]) => store(JSON.stringify(next))
  const toggle = (c: Col) => keep(cols.includes(c) ? cols.filter(x => x !== c) : ALL.filter(x => x === c || cols.includes(x)))

  function startResize(e: React.PointerEvent, c: Col | 'name') {
    e.preventDefault(); e.stopPropagation()
    const x0 = e.clientX, w0 = widths[c]
    const th = (e.currentTarget as HTMLElement).parentElement as HTMLElement
    const move = (ev: PointerEvent) => { th.style.width = `${Math.max(56, w0 + ev.clientX - x0)}px` }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      storeWidths(JSON.stringify({ ...JSON.parse(widthsStored ?? '{}'), [c]: Math.max(56, Math.round(w0 + ev.clientX - x0)) }))
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  async function setType(stayId: string, value: string) {
    const { error } = await createClient().from('stay_staff').upsert({ stay_id: stayId, guest_type: value || null }, { onConflict: 'stay_id' })
    setTyping('')
    if (error) setNote(`That didn't save: ${error.message}`)
    else router.refresh()
  }
  async function setHours(r: ContactRow, value: string) {
    setHouring('')
    const stay = r.stay!
    const was = r.sheet?.hours ?? null
    const n = value.trim() === '' ? 0 : Number(value)
    if (!Number.isInteger(n) || n < 0 || n > 80) return setNote('Hours a week: a whole number from 0 to 80.')
    if ((n || null) === was) return
    const db = createClient()
    const { error } = await db.from('stays').update({ hours_per_week: n || null }).eq('id', stay.id)
    if (error) return setNote(`That didn't save: ${error.message}`)
    await db.from('stay_events').insert({ stay_id: stay.id, kind: 'changed', body: n ? `Work-trade: ${n} hours a week${was ? ` (was ${was})` : ''}` : `No work-trade (was ${was ?? 0} hours a week)` })
    router.refresh()
  }
  function download() {
    const blob = new Blob([`\ufeff${csv(table(rows))}`], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `stays-contacts-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  async function copy() {
    try { await navigator.clipboard.writeText(tsv(table(rows))); setNote('Copied: paste it into the sheet (one row per stay, its columns).') }
    catch { setNote('Your browser didn\'t let me copy. Use Download as CSV.') }
  }
  const stays = rows.filter(r => r.stay).length

  // Groups, in a sensible order: statuses as in the list, types as in the rule, months by date
  const groups: { key: string; label: string; rows: ContactRow[]; status?: Status }[] = []
  if (!groupBy) groups.push({ key: 'all', label: '', rows })
  else {
    const keyOf = (r: ContactRow) => groupBy === 'status' ? (rowStatus(r) ?? 'none') : groupBy === 'type' ? (r.sheet?.guestType ?? 'none') : (r.stay?.checkIn?.slice(0, 7) ?? '9999')
    const order = groupBy === 'status' ? [...ACTION_ORDER, 'none'] : groupBy === 'type' ? [...GUEST_TYPES, 'none'] : [...new Set(rows.map(keyOf))].sort()
    for (const k of order) {
      const list = rows.filter(r => keyOf(r) === k)
      if (!list.length) continue
      const label = groupBy === 'status' ? (k === 'none' ? 'No stay' : STATUS_LABEL[k as Status]) : groupBy === 'type' ? (k === 'none' ? 'No stay' : GUEST_TYPE_LABEL[k as GuestType]) : k === '9999' ? 'No dates' : monthOf(k)
      groups.push({ key: k, label, rows: list, status: groupBy === 'status' && k !== 'none' ? k as Status : undefined })
    }
  }
  const nameW = phone ? Math.min(widths.name, 140) : widths.name
  // On a phone the status pill needs less than its desktop width; the rest keep theirs
  const w = (c: Col) => (phone && c === 'status' ? Math.min(widths.status, 120) : widths[c])
  const width = nameW + cols.reduce((n, c) => n + w(c), 0)
  // The status stays in view next to the name when the grid scrolls sideways (Sonia, 28 Nov: the status, action and
  // type slid under the name and "some fields are not readable at all"); not on a phone, where the two together were
  // wider than the screen (QA, 29 Nov)
  const pin = (c: Col, i: number) => !phone && i === 0 && c === 'status'

  return (
    <div className="sh">
      <div className="sh-tools">
        <button type="button" className={`ct-chip${picking ? ' on' : ''}`} aria-expanded={picking} onClick={() => setPicking(v => !v)}><Icon name="filter" size={14} />Columns</button>
        <button type="button" className="ct-chip" onClick={() => { keep(DEFAULT_VIEW); storeWidths('{}') }} title="Status, action, dates, type, hours and what's to pay first">Team view</button>
        <button type="button" className="ct-chip" onClick={() => { keep(SHEET_VIEW); storeWidths('{}') }} title="The columns of the team's CRM sheet, in its order">{STAY_SETTINGS?.sheetName || 'Sheet order'}</button>
        <button type="button" className="ct-chip" onClick={() => keep(ALL)}>All columns</button>
        <span className="sh-gap" />
        <button type="button" className="ct-chip" onClick={download} disabled={!stays}><Icon name="file" size={14} />Download as CSV</button>
        <button type="button" className="ct-chip" onClick={() => void copy()} disabled={!stays}><Icon name="list" size={14} />Copy for Google Sheets</button>
      </div>
      {picking && (
        <div className="sh-pick" role="group" aria-label="Columns">
          {ALL.map(c => <label key={c}><input type="checkbox" checked={cols.includes(c)} onChange={() => toggle(c)} />{COL_LABEL[c]}</label>)}
        </div>
      )}
      {note && <p className="sty-quiet" role="status">{note}</p>}
      <div className="sh-scroll" style={hydrated ? undefined : { visibility: 'hidden' }}>
        <table className="sh-table sh-grid" style={{ width }}>
          <colgroup><col style={{ width: nameW }} />{cols.map(c => <col key={c} style={{ width: w(c) }} />)}</colgroup>
          <thead><tr>
            <th>Name<span className="sh-rs" onPointerDown={e => startResize(e, 'name')} aria-hidden="true" /></th>
            {cols.map((c, i) => <th key={c} title={COL_LABEL[c]} className={[NUM.includes(c) ? 'num' : '', pin(c, i) ? 'sh-pin' : ''].join(' ').trim() || undefined} style={pin(c, i) ? { left: nameW } : undefined}>{COL_LABEL[c]}<span className="sh-rs" onPointerDown={e => startResize(e, c)} aria-hidden="true" /></th>)}
          </tr></thead>
          {groups.map(g => (
            <tbody key={g.key}>
              {g.label && (
                <tr className="sh-group"><th colSpan={cols.length + 1}>
                  {/* The label is its own sticky box: a whole-width cell can't stay in view when the grid scrolls sideways */}
                  <span className="sh-group-l">{g.status && <i className={`stc-dot ${stc(g.status)}`} aria-hidden="true" />}{g.label} <span>{g.rows.length}</span></span>
                </th></tr>
              )}
              {g.rows.map(r => (
                <tr key={r.key} className={onOpen ? 'sh-click' : undefined} tabIndex={onOpen ? 0 : undefined}
                  onClick={e => { if (onOpen && !(e.target as HTMLElement).closest('a, button, select, input')) onOpen(r) }}
                  onKeyDown={e => { if (onOpen && e.key === 'Enter' && e.target === e.currentTarget) onOpen(r) }}>
                  <th scope="row">
                    <span className="sh-name">
                      {r.avatar ? <img src={r.avatar} alt="" /> : <i aria-hidden="true">{(r.name[0] ?? '?').toUpperCase()}</i>}
                      <b>{r.name}</b>
                      {r.presence && <PresenceBadge p={r.presence} compact />}
                    </span>
                  </th>
                  {cols.map((c, i) => (
                    <td key={c} className={[NUM.includes(c) ? 'num' : '', pin(c, i) ? 'sh-pin' : ''].join(' ').trim() || undefined} style={pin(c, i) ? { left: nameW } : undefined}>
                      {c === 'status' ? <span className="sh-pill"><StatusPill status={rowStatus(r)} missing={r.stay?.missing} /></span>
                      : c === 'action' ? <ActionCell r={r} access={access} today={today} onOpen={onOpen} />
                      : c === 'type' && r.stay && canSet && typing === r.stay.id ? (
                        <select className={`sh-type sh-type--${r.sheet?.guestType ?? 'guest'}`} value={r.sheet?.guestTypeSet ? r.sheet.guestType : ''} aria-label={`Type for ${r.name}`} autoFocus
                          onChange={e => void setType(r.stay!.id, e.target.value)} onBlur={() => setTyping('')} onKeyDown={e => { if (e.key === 'Escape') setTyping('') }}>
                          <option value="">{r.sheet ? `Worked out: ${GUEST_TYPE_LABEL[r.sheet.guestType]} (guessed)` : 'Worked out'}</option>
                          {GUEST_TYPES.map(t => <option key={t} value={t}>{GUEST_TYPE_LABEL[t]}</option>)}
                        </select>
                      ) : c === 'type' && r.stay && canSet && r.sheet ? (
                        <button type="button" className={`sh-type sh-type--${r.sheet.guestType} sh-type--btn`} title="Change the type" aria-label={`Type for ${r.name}: ${r.sheet.guestTypeLabel}. Change it`} onClick={() => setTyping(r.stay!.id)}>
                          {r.sheet.guestTypeLabel}{r.sheet.guestTypeSet ? '' : <small className="sh-sub" title="Worked out from their nights and hours; click to set it"> (guessed)</small>}
                        </button>
                      ) : c === 'type' && r.sheet ? <span className={`sh-type sh-type--${r.sheet.guestType}`} title={r.sheet.guestTypeSet ? undefined : 'Worked out from their nights and hours'}>{r.sheet.guestTypeLabel}{r.sheet.guestTypeSet ? '' : ' (guessed)'}</span>
                      : c === 'paid' && r.sheet?.noAmount ? <span className="sh-warn" title="Marked paid, but no amount was recorded (imported from the room bookings). Add the total on the stay page.">not recorded</span>
                      : c === 'toBePaid' && r.sheet?.noAmount ? <span className="sh-warn" title="No total recorded for this stay: add it on the stay page">no total</span>
                      : c === 'toBePaid' && r.sheet?.estimate && r.sheet.toBePaid ? (
                        // No total yet: the price list's estimate, in the stay page's words ("About $304 · incl. 10% VAT")
                        <span title={`By the price list, until a total is set: ${r.sheet.owedNote === 'apprentice' ? `an apprentice: ${money(r.sheet.apprentice ?? 0, r.stay?.currency)} a month, food included` : r.sheet.owedNote === 'food' ? 'their hours pay for a dorm bed, so food only' : r.sheet.owedNote === 'difference' ? 'their hours pay for a dorm bed; this place costs the difference (food is in the extra charges)' : r.sheet.owedNote === 'difference + food' ? 'their hours pay for a dorm bed; this place costs the difference, plus food' : r.sheet.hoursOff ? `the place for these dates, less ${money(r.sheet.hoursOff.perMonth, r.stay?.currency)} a month for ${r.sheet.hoursOff.hours} hours a week` : 'the place for these dates'}`}>about {cell(r, c)}{r.sheet.vat ? <> <small className="sh-sub">{r.sheet.vat}</small></> : null}</span>
                      )
                      : c === 'food' && r.sheet?.covered ? (r.sheet.food !== null ? <span title={`Bed covered by work-trade; food ${FOOD_DAY_TEXT} a day, already in To be paid`}>{cell(r, c)}</span> : <span className="sh-sub">{FOOD_DAY_TEXT}/day</span>)
                      : c === 'hours' && r.stay && access.admin && houring === r.stay.id ? (
                        <input className="v4-input sh-hours" inputMode="numeric" defaultValue={r.sheet?.hours ?? ''} aria-label={`Hours a week for ${r.name}`} autoFocus placeholder="0"
                          onBlur={e => void setHours(r, e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = String(r.sheet?.hours ?? ''); e.currentTarget.blur() } }} />
                      ) : c === 'hours' && r.stay && access.admin ? (
                        <button type="button" className="sh-hours-btn" title="Set hours a week" aria-label={`Hours a week for ${r.name}: ${r.sheet?.hours ?? (r.sheet?.noWorkTrade ? NO_WORK_TRADE : hoursMissing(r) ? 'not recorded' : 'none')}. Change it`} onClick={() => setHouring(r.stay!.id)}>
                          {r.sheet?.hours ? r.sheet.hours : r.sheet?.noWorkTrade ? <span className="sh-sub">{NO_WORK_TRADE}</span> : hoursMissing(r) ? <span className="sh-warn">not recorded</span> : <span className="sh-none">–</span>}
                        </button>
                      ) : c === 'hours' && r.sheet && !r.sheet.hours ? (r.sheet.noWorkTrade ? <span className="sh-sub">{NO_WORK_TRADE}</span> : hoursMissing(r) ? <span className="sh-warn" title="A volunteer with no hours a week recorded">not recorded</span> : <span className="sh-none" title="Nobody recorded hours a week: add them if they volunteer">–</span>)
                      : cell(r, c) || <span className="sh-none">–</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className="sty-quiet">Click a row to open the person. Drag a column&apos;s edge to widen it; click a type to change it. The export has one row per stay in the columns of the Contacts tab of the team&apos;s CRM sheet: number, name, code, guest type or event, arrival, departure, days, nights, total, paid, to be paid, accommodation, gender, source, email, phone, payment method. Type is worked out from the nights and hours (10+ hours a week: Volunteer; 28+ nights: Digital nomad; else Guest) unless the team sets it; a worked-out type says (guessed). Only the team makes someone an Apprentice, and that sets the apprentice price.{STAY_SETTINGS?.food.perDay ? <> Work-trade: {WORK_TRADE_HOURS}+ hours a week{workTradeLength()} pay for a dorm bed and food is {FOOD_DAY_TEXT} a day; a nicer place costs the difference from a dorm bed plus food. That is To be paid until the team sets a total; the Food column is the part of it that is food.</> : null}</p>
    </div>
  )
}
