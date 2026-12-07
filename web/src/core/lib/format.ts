export const AVATAR_COLORS = [
  '#1d4ed8', '#7c3aed', '#0f766e', '#b45309', '#be185d',
  '#15803d', '#0369a1', '#9333ea',
]

/* ─── Dates: one format everywhere (design/decisions.md #155) ──────────────────────────────────────────────
 * Day first, short, the English names: "5 Dec", "Fri 5 Dec", "5 Dec 2026" when the year matters, times on the
 * 24-hour clock ("14:30"). Every page and email formats dates with fmtDate (or fmtDateRange), never with
 * toLocaleDateString: the browser's and the server's locale data differ ("Sept" or "Sep", a comma or none), so
 * the string is built here from the date's parts and reads the same everywhere, with no hydration mismatch.
 */

/** What fmtDate writes, for Friday 5 December 2026, 14:30 */
export type DateStyle =
  | 'day'           // 5 Dec
  | 'weekday'       // Fri 5 Dec
  | 'year'          // 5 Dec 2026
  | 'weekdayYear'   // Fri 5 Dec 2026
  | 'long'          // Friday 5 December
  | 'longYear'      // 5 December 2026
  | 'dow'           // Fri
  | 'dowDay'        // Fri 5
  | 'month'         // Dec
  | 'monthLong'     // December
  | 'monthYear'     // Dec 2026
  | 'monthLongYear' // December 2026
  | 'time'          // 14:30
  | 'hour'          // 14:00
  | 'dayTime'       // 5 Dec, 14:30
  | 'weekdayTime'   // Fri 14:30
  | 'yearTime'      // 5 Dec 2026, 14:30

export interface DateOptions {
  /** An IANA time zone ("Europe/Lisbon"). Default: the runtime's own, except for a date-only "2026-12-05", which
   *  is a calendar day and is always read in UTC so it never slips a day. */
  timeZone?: string
  /** Add the year when it isn't this year ("5 Dec" this year, "5 Dec 2025" last year) */
  yearIfOther?: boolean
  /** Written for a missing or unreadable date. Default "—" */
  empty?: string
}

type DateInput = string | number | Date | null | undefined

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** A date-only string is noon UTC on that day; anything else as Date reads it. null when missing or unreadable. */
export function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null
  const d = value instanceof Date ? value : typeof value === 'string' && DATE_ONLY.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

interface Parts { weekday: string; day: string; month: string; year: string; hour: string; minute: string }

const formatters = new Map<string, Intl.DateTimeFormat>()
function partsOf(d: Date, timeZone: string | undefined): Parts {
  const key = timeZone ?? ''
  let f = formatters.get(key)
  if (!f) {
    // en-US only for the names; the order is ours
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
    formatters.set(key, f)
  }
  const p: Record<string, string> = {}
  for (const { type, value } of f.formatToParts(d)) p[type] = value
  return { weekday: p.weekday, day: p.day, month: p.month, year: p.year, hour: p.hour === '24' ? '00' : p.hour, minute: p.minute }
}

const WITH_YEAR: Partial<Record<DateStyle, DateStyle>> = {
  day: 'year', weekday: 'weekdayYear', long: 'longYear', month: 'monthYear', monthLong: 'monthLongYear', dayTime: 'yearTime',
}

function write(p: Parts, style: DateStyle): string {
  const wd = p.weekday.slice(0, 3)
  const mon = p.month.slice(0, 3)
  const hm = `${p.hour}:${p.minute}`
  switch (style) {
    case 'day': return `${p.day} ${mon}`
    case 'weekday': return `${wd} ${p.day} ${mon}`
    case 'year': return `${p.day} ${mon} ${p.year}`
    case 'weekdayYear': return `${wd} ${p.day} ${mon} ${p.year}`
    case 'long': return `${p.weekday} ${p.day} ${p.month}`
    case 'longYear': return `${p.day} ${p.month} ${p.year}`
    case 'dow': return wd
    case 'dowDay': return `${wd} ${p.day}`
    case 'month': return mon
    case 'monthLong': return p.month
    case 'monthYear': return `${mon} ${p.year}`
    case 'monthLongYear': return `${p.month} ${p.year}`
    case 'time': return hm
    case 'hour': return `${p.hour}:00`
    case 'dayTime': return `${p.day} ${mon}, ${hm}`
    case 'weekdayTime': return `${wd} ${hm}`
    case 'yearTime': return `${p.day} ${mon} ${p.year}, ${hm}`
  }
}

/** A date (ISO string, "2026-12-05", epoch ms or Date) in the one format: fmtDate(x) = "5 Dec", fmtDate(x, 'weekday') =
 *  "Fri 5 Dec" (DateStyle lists them all). Missing or unreadable: "—", or `empty`. */
export function fmtDate(value: DateInput, style: DateStyle = 'day', opts: DateOptions = {}): string {
  const d = toDate(value)
  if (!d) return opts.empty ?? '—'
  const timeZone = opts.timeZone ?? (typeof value === 'string' && DATE_ONLY.test(value) ? 'UTC' : undefined)
  const p = partsOf(d, timeZone)
  if (opts.yearIfOther && WITH_YEAR[style] && p.year !== partsOf(new Date(), timeZone).year) style = WITH_YEAR[style]!
  return write(p, style)
}

/** Two days as one span, the shared parts once: "5–12 Dec 2026", "28 Nov – 4 Dec 2026", "28 Dec 2026 – 4 Jan 2027".
 *  `year: false` leaves the year out ("5–12 Dec"). One day: that day. */
export function fmtDateRange(from: DateInput, to: DateInput, opts: DateOptions & { year?: boolean } = {}): string {
  const a = toDate(from), b = toDate(to)
  const style: DateStyle = opts.year === false ? 'day' : 'year'
  if (!a || !b) return fmtDate(a ? from : to, style, opts)
  const tzOf = (v: DateInput) => opts.timeZone ?? (typeof v === 'string' && DATE_ONLY.test(v) ? 'UTC' : undefined)
  const p = partsOf(a, tzOf(from)), q = partsOf(b, tzOf(to))
  const year = opts.year === false ? '' : ` ${q.year}`
  if (p.year === q.year && p.month === q.month) {
    return p.day === q.day ? `${p.day} ${p.month.slice(0, 3)}${year}` : `${p.day}–${q.day} ${q.month.slice(0, 3)}${year}`
  }
  if (p.year === q.year || opts.year === false) return `${p.day} ${p.month.slice(0, 3)} – ${q.day} ${q.month.slice(0, 3)}${year}`
  return `${write(p, 'year')} – ${write(q, 'year')}`
}

/** Long date with year for a deadline: "5 Dec 2026"; none: "No deadline" */
export function formatDeadline(d: DateInput): string {
  return fmtDate(d, 'year', { empty: 'No deadline' })
}

/* ─── Words ──────────────────────────────────────────────────────────────────────────────────────────────── */

/** "1 task", "3 tasks"; give the plural when it isn't the word + s: plural(2, 'person', 'people') */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** Two letters for a round avatar without a photo: first and last name's first letters ("Ana Lima" → "AL");
 *  one name gives one letter; nothing usable gives "?" */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

/** Text made safe to put into HTML (emails): & < > " ' as entities */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

/* ─── Colours ────────────────────────────────────────────────────────────────────────────────────────────── */

/** Deterministic color from any ID string, drawn from AVATAR_COLORS */
export function colorForId(id: string | null | undefined): string {
  if (!id) return AVATAR_COLORS[0]
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash)
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

/** First character of a name, uppercased — returns "?" if empty */
export function initialForName(name: string | null | undefined): string {
  if (!name) return '?'
  return name.trim().charAt(0).toUpperCase()
}
