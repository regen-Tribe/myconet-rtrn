/**
 * Date math for the calendar views. The calendar shows the community's own time
 * (`timeZone` in instance/config.jsonc) to every viewer, wherever they are: an
 * event's instant goes through `wall()` before any day or hour is read from it,
 * and a typed time goes back through `fromWall()`. Day objects (grid cells, the
 * anchor, `now`) are wall-clock Dates whose local fields read the community's
 * date and time. Call these only after mount (the server renders in UTC).
 */

import type { CalendarEvent } from '../types'
import { fmtDate, fmtDateRange } from '@/core/lib/format'

/** The community's time zone, e.g. "America/Costa_Rica". */
export const COMMUNITY_TZ = process.env.NEXT_PUBLIC_COMMUNITY_TIME_ZONE || 'UTC'

let wallFmt: Intl.DateTimeFormat | null = null
function wallParts(t: number): number[] {
  wallFmt ??= new Intl.DateTimeFormat('en-US', {
    timeZone: COMMUNITY_TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  })
  const p: Record<string, number> = {}
  for (const x of wallFmt.formatToParts(t)) if (x.type !== 'literal') p[x.type] = Number(x.value)
  return [p.year, p.month - 1, p.day, p.hour, p.minute, p.second]
}

/**
 * The community's wall-clock time at an instant, as a Date whose local fields read it.
 * One gap: a time that doesn't exist on the viewer's own clock (the hour skipped the
 * night their clock goes forward) reads an hour later for them.
 */
export function wall(v: string | number | Date): Date {
  const t = new Date(v).getTime()
  const [y, mo, d, h, mi, s] = wallParts(t)
  return new Date(y, mo, d, h, mi, s, ((t % 1000) + 1000) % 1000)
}

/** "Costa Rica" for "America/Costa_Rica": the place whose clock the calendar shows. */
export function communityPlace(): string {
  return (COMMUNITY_TZ.split('/').pop() ?? COMMUNITY_TZ).replace(/_/g, ' ')
}

/** True when the viewer's own clock reads differently from the community's right now. */
export function viewerClockDiffers(): boolean {
  return Math.abs(wallNow().getTime() - Date.now()) >= 60_000
}

/** Now, on the community's clock. */
export function wallNow(): Date {
  return wall(Date.now())
}

/** "2026-12-07T18:00" (or a wall-clock Date) read as the community's time → the real instant. */
export function fromWall(v: string | Date): Date {
  let y: number, mo: number, d: number, h = 0, mi = 0
  if (typeof v === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v)
    if (!m) return new Date(NaN)
    ;[y, mo, d] = [+m[1], +m[2] - 1, +m[3]]
    if (m[4]) [h, mi] = [+m[4], +m[5]]
  } else {
    ;[y, mo, d, h, mi] = [v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes()]
  }
  const guess = Date.UTC(y, mo, d, h, mi)
  const offset = (t: number) => { const [a, b, c, e, f, g] = wallParts(t); return Date.UTC(a, b, c, e, f, g) - Math.floor(t / 1000) * 1000 }
  let t = guess - offset(guess)
  const second = offset(t)
  if (guess - second !== t) t = guess - second
  return new Date(t)
}

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** Weeks run Monday to Sunday */
export const WEEK_LABELS = [...DAY_LABELS.slice(1), DAY_LABELS[0]]

export function startOfDay(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function startOfWeek(d: Date): Date {
  const x = startOfDay(d)
  return addDays(x, -((x.getDay() + 6) % 7))
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** "2026-11-05" in local time — used as a map key. */
export function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** 42 days (6 weeks) covering the month that contains `anchor`. */
export function monthGrid(anchor: Date): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const start = startOfWeek(first)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

export function weekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** When an event starts and ends, on the community's clock. */
export function eventStart(e: CalendarEvent): Date {
  return wall(e.starts_at)
}

function eventEnd(e: CalendarEvent): Date {
  return wall(e.ends_at ?? e.starts_at)
}

/** Every community day an event touches (multi-day events appear on each day). */
export function eventDayKeys(e: CalendarEvent): string[] {
  const keys: string[] = []
  let d = startOfDay(eventStart(e))
  const last = startOfDay(eventEnd(e))
  // Cap so a bad end date can't spin forever
  for (let i = 0; d <= last && i < 62; i++, d = addDays(d, 1)) keys.push(dayKey(d))
  return keys
}

export function groupByDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>()
  for (const e of events) {
    for (const k of eventDayKeys(e)) {
      const list = map.get(k)
      if (list) list.push(e)
      else map.set(k, [e])
    }
  }
  for (const list of map.values()) list.sort(compareEvents)
  return map
}

/** All-day first, then by start time. */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
  return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
}

/** `now` is a wall-clock Date (`wallNow()`). */
export function isPast(e: CalendarEvent, now: Date): boolean {
  return eventEnd(e) < (e.all_day ? startOfDay(now) : now)
}

export function fmtTime(iso: string): string {
  return fmtDate(iso, 'time', { timeZone: COMMUNITY_TZ })
}

export function fmtDayLong(d: Date): string {
  return fmtDate(d, 'long')
}

export function fmtMonthTitle(d: Date): string {
  return fmtDate(d, 'monthLongYear')
}

export function fmtWeekTitle(anchor: Date): string {
  const days = weekDays(anchor)
  const a = days[0], b = days[6]
  return fmtDateRange(a, b)
}

/** "Thu 5 Nov · 18:00 – 20:00", "Thu 5 Nov · All day", or a multi-day range. */
export function fmtEventWhen(e: CalendarEvent): string {
  const start = eventStart(e)
  const end = e.ends_at ? wall(e.ends_at) : null
  const day = (d: Date) => fmtDate(d, 'weekday')
  if (e.all_day) {
    return end && !sameDay(start, end) ? `${day(start)} – ${day(end)} · All day` : `${day(start)} · All day`
  }
  if (!end) return `${day(start)} · ${fmtTime(e.starts_at)}`
  if (sameDay(start, end)) return `${day(start)} · ${fmtTime(e.starts_at)} – ${fmtTime(e.ends_at!)}`
  return `${day(start)} ${fmtTime(e.starts_at)} – ${day(end)} ${fmtTime(e.ends_at!)}`
}

/** ISO → value for <input type="datetime-local"> on the community's clock (back with `fromWall`). */
export function toLocalInput(iso: string | null): string {
  return iso ? wallInput(wall(iso)) : ''
}

/** A wall-clock Date → value for <input type="datetime-local">. */
export function wallInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** ISO → value for <input type="date"> on the community's clock. */
export function toLocalDateInput(iso: string | null): string {
  return iso ? dayKey(wall(iso)) : ''
}
