/**
 * What a guest reads and agrees to in Finish booking, read from the community's second brain (server only): the
 * Community Agreements note and the stay agreement template (instance/config.jsonc › stays.agreements.note and
 * .stayNote, paths in knowledge.repo). An edit to either note shows on the next Finish booking, with no code change.
 *
 * The notes are written for two readers: the guest part comes first, the team's part after a line of three dashes
 * (`---`). Guests get only the first part, without the review marks: "(approved)", "(draft)", "*(new)*", the
 * "**To fill**" and "**To decide**" lines, and lines that are only an italic note. The stay agreement's {{placeholders}}
 * are filled from the stay; a table row whose value is empty and a {{#if key}}…{{/if}} block whose key is empty are
 * left out. Each note's `version` (front matter) is what the stay keeps when the guest agrees.
 *
 * Light on purpose (Workers free plan): one GitHub call per note, kept 5 minutes per isolate. A failed read is logged
 * with GitHub's status, never the token (`wrangler tail` shows why), and falls back on the note's saved copy
 * (agreement-copies.ts: every good read saves it), so the guest sees the same steps and agrees to that version; the team
 * is emailed once a day per note. A fallback is kept 1 minute, so a fixed token shows quickly.
 */
import { secondBrainOn } from '@/modules/m18-meetings/lib/second-brain'
import { savedCopy, saveCopy } from './agreement-copies'
import { STAY_SETTINGS } from './config'
import { GUEST_TYPE_LABEL, guestTypeOf, nightsBetween } from './guest-type'
import { vatSay } from './money'
import { workTradeOf, type StayPrice } from './work-trade'
import { fullName, money } from './show'
import type { StayPersonRow, StayRow } from './types'

export interface AgreementSection { title: string; md: string }
export interface AgreementPart { title: string; sections: AgreementSection[] }
export interface AgreementDoc {
  title: string
  version: string
  /** status: draft in the note's front matter */
  draft: boolean
  /** The lines before the first part (who reads it, when) */
  intro: string
  parts: AgreementPart[]
}
export interface Agreements { community: AgreementDoc | null; stay: AgreementDoc | null }

const TTL_MS = 5 * 60_000
const FALLBACK_TTL_MS = 60_000
const TIMEOUT_MS = 8_000
const cache = new Map<string, { until: number; text: string | null }>()

/** The note's text: from the second brain, or its saved copy when that can't be read; null when neither is there */
async function fetchNote(path: string, title: string): Promise<string | null> {
  if (!path) return null
  const hit = cache.get(path)
  if (hit && Date.now() < hit.until) return hit.text
  const read = secondBrainOn() ? await readNote(path) : { error: `the second brain is off (missing ${['KNOWLEDGE_REPO', 'SECOND_BRAIN_GITHUB_TOKEN'].filter(k => !process.env[k]).join(' and ')})` }
  if ('text' in read) {
    cache.set(path, { until: Date.now() + TTL_MS, text: read.text })
    await saveCopy(path, read.text)
    return read.text
  }
  if (!secondBrainOn()) console.warn(`[stays] agreements not read (${path}): ${read.error}`)
  const text = await savedCopy(path, read.error, { title, noteUrl: noteUrl(path) })
  cache.set(path, { until: Date.now() + FALLBACK_TTL_MS, text })
  return text
}

const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/')
const noteUrl = (path: string) =>
  `https://github.com/${process.env.KNOWLEDGE_REPO ?? ''}/blob/${encodeURIComponent(process.env.KNOWLEDGE_BRANCH || 'main')}/${enc(path)}`

/**
 * The note from GitHub, as second-brain.ts › readFile reads it, but saying why when it can't: the status, GitHub's
 * message and the permissions it wanted (x-accepted-github-permissions), so a token without access, a moved note or a
 * rate limit shows in the Worker's logs. `error` is the same in plain words, for the team's email (never a token).
 */
async function readNote(path: string): Promise<{ text: string } | { error: string }> {
  const repo = process.env.KNOWLEDGE_REPO
  const branch = process.env.KNOWLEDGE_BRANCH || 'main'
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/contents/${enc(path)}?ref=${encodeURIComponent(branch)}`, {
      headers: {
        Authorization: `Bearer ${process.env.SECOND_BRAIN_GITHUB_TOKEN}`,
        Accept: 'application/vnd.github.raw+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'myconet-agent',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (res.ok) return { text: await res.text() }
    const body = await res.text().catch(() => '')
    let message = body.slice(0, 160)
    try { message = (JSON.parse(body) as { message?: string }).message ?? message } catch { /* not JSON */ }
    console.warn('[stays] agreements not read: GitHub ' + res.status + ' ' + JSON.stringify({
      repo, branch, path, message,
      wanted: res.headers.get('x-accepted-github-permissions'),
      rateLimitLeft: res.headers.get('x-ratelimit-remaining'),
    }))
    return { error: `GitHub said ${res.status}${message ? `: ${message}` : ''}` }
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    console.warn('[stays] agreements not read: fetch failed ' + JSON.stringify({ repo, branch, path, error: String(e) }))
    return { error: timedOut ? `GitHub didn't answer within ${TIMEOUT_MS / 1000} seconds` : `GitHub couldn't be reached (${e instanceof Error ? e.message : e})` }
  }
}

/** The two notes as they are in the second brain now, filled for this stay (the stay agreement); null when not set up */
export async function loadAgreements(values: Record<string, string> = {}): Promise<Agreements> {
  const a = STAY_SETTINGS?.agreements
  const [community, stay] = await Promise.all([fetchNote(a?.note ?? '', a?.title || 'Community Agreements'), fetchNote(a?.stayNote ?? '', 'stay agreement')])
  return {
    community: community ? parseNote(community, values) : null,
    stay: stay ? parseNote(stay, values) : null,
  }
}

/** What the stay keeps when the guest agrees: "community 0.5 · stay 0.2" (at most 40 characters) */
export function versionLabel(x: Agreements): string {
  const parts = [x.community && `community ${x.community.version}`, x.stay && `stay ${x.stay.version}`].filter(Boolean)
  return (parts.length ? parts.join(' · ') : STAY_SETTINGS?.agreements.version || 'draft').slice(0, 40)
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "5 Jan 2027": a contract names the year */
function longDay(d: string | null | undefined): string {
  if (!d) return ''
  const [y, m, dd] = d.slice(0, 10).split('-').map(Number)
  return y && m && dd ? `${dd} ${MONTH[m - 1]} ${y}` : ''
}

type Person = Pick<StayPersonRow, 'first_name' | 'last_name' | 'is_booker' | 'is_child' | 'age' | 'email'>

/**
 * The stay agreement's placeholders, from the stay as the team confirmed it. Work-trade (lib/work-trade.ts): from
 * `stays.food.fromHours` hours a week (20) the bed is covered and food is $20 a day (Sonia, 28 Nov: "20 h a week or
 * more then they get full bed exchange and pay for food 20 usd"). An apprentice the team approved pays the apprentice
 * price instead, food included (Sonia, 4 Dec).
 */
export function stayValues(s: StayRow, people: Person[], roomName: string | null, communityVersion = '', price: StayPrice | null = null, guestType: string | null = null): Record<string, string> {
  const booker = people.find(p => p.is_booker) ?? people[0]
  const nights = nightsBetween(s.check_in, s.check_out)
  const hours = s.hours_per_week ?? 0
  // The team's type when they set one (an apprentice only ever is): the form can't make anyone an apprentice
  const type = guestTypeOf(nights, hours, guestType).type
  const wt = workTradeOf(hours, nights)
  // An apprentice's price includes food (Sonia, 4 Dec)
  const paysFood = wt.food !== null && !price?.apprentice
  const total = s.total_amount === null ? null : Number(s.total_amount)
  const deposit = s.deposit_amount === null ? null : Number(s.deposit_amount)
  // The place's price for these dates. On work-trade the hours pay for a dorm bed only: a dorm bed is in exchange, any
  // other place shows its price less the dorm bed (the QA re-test, 29 Nov: a private room said "In exchange for your
  // hours" beside Food $140 and Total $304, which didn't add up)
  const vat = vatSay(price)
  const wtp = price?.workTrade
  const roomPrice = price?.apprentice ? `The apprentice price: ${money(price.apprentice.perMonth, s.currency)} a month, food included`
    : wtp?.dorm ? 'In exchange for your hours'
    // Whole amounts, so the three figures, the food and the total add up as shown; VAT is said once, on the total
    : wtp && price ? `${money(Math.round(price.base.total), s.currency)} less ${money(Math.round(price.base.total) - Math.round(price.total - wtp.food), s.currency)} for your hours (a dorm bed) = ${money(Math.round(price.total - wtp.food), s.currency)}`
    : price ? money(Math.round(price.base.total), s.currency)
    : paysFood ? 'Your hours pay for a dorm bed; the team confirms the rest'
    : ''
  return {
    reference: s.ref,
    booker_name: booker ? fullName(booker) : '',
    booker_email: booker?.email ?? '',
    people: people.map(p => `${fullName(p)}${p.is_child && p.age !== null ? ` (${p.age})` : ''}`).join(', '),
    kind_of_stay: `${GUEST_TYPE_LABEL[type]}${hours ? `, ${hours} hours a week` : ''}`,
    arrival: longDay(s.check_in),
    departure: longDay(s.check_out),
    nights: nights ? String(nights) : '',
    place: roomName ?? 'To be agreed with the team',
    room_price: roomPrice,
    hours_per_week: hours ? String(hours) : '',
    food: paysFood ? `${money(wt.food, s.currency)} (${money(wt.perDay, s.currency)} a day)` : '',
    total: total !== null && vat ? `${money(total, s.currency)}, ${vat}` : money(total, s.currency),
    deposit: money(deposit, s.currency),
    deposit_due: longDay(s.hold_until),
    balance: total !== null && deposit !== null ? money(Math.max(0, total - deposit), s.currency) : '',
    agreements_version: communityVersion,
    agreed_on: longDay(s.agreed_at ?? new Date().toISOString()),
  }
}

/** A note → what a guest reads: front matter read, the team's part and the review marks dropped, placeholders filled */
export function parseNote(raw: string, values: Record<string, string>): AgreementDoc {
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(raw)
  const meta: Record<string, string> = {}
  for (const line of (fm?.[1] ?? '').split('\n')) {
    const m = /^(\w+):\s*(.*)$/.exec(line)
    if (m) meta[m[1]] = m[2].trim()
  }
  let body = fm ? raw.slice(fm[0].length) : raw
  body = body.split(/\n---\s*\n/)[0] // the team's part starts at the first "---" line
  body = body.replace(/\{\{#if (\w+)\}\}\n?([\s\S]*?)\{\{\/if\}\}\n?/g, (_, k: string, inner: string) => (values[k] ? inner : ''))
  body = body.replace(/\{\{(\w+)\}\}/g, (_, k: string) => values[k] ?? '')

  const doc: AgreementDoc = { title: meta.title ?? '', version: meta.version ?? '', draft: meta.status === 'draft', intro: '', parts: [] }
  let part: AgreementPart | null = null
  let section: AgreementSection | null = null
  let skipping = false
  const intro: string[] = []
  for (const rawLine of body.split('\n')) {
    const line = clean(rawLine)
    if (line === null) continue
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    if (h) {
      const title = h[2].replace(/\s*\((approved|draft)[^)]*\)\s*$/i, '').trim()
      if (h[1] === '#') { doc.title = doc.title || title; continue }
      skipping = /^I agree\b/i.test(title) // the screen has its own "I agree"
      if (skipping) continue
      if (h[1] === '##') { part = { title, sections: [] }; doc.parts.push(part); section = null; continue }
      if (!part) { part = { title: '', sections: [] }; doc.parts.push(part) }
      section = { title, md: '' }
      part.sections.push(section)
      continue
    }
    if (skipping) continue
    if (section) section.md += `${line}\n`
    else if (part) { section = { title: part.title, md: `${line}\n` }; part.sections.push(section) }
    else intro.push(line)
  }
  doc.intro = intro.join('\n').trim()
  for (const p of doc.parts) {
    p.sections = p.sections.map(s => ({ ...s, md: dropEmptyRows(s.md).trim() })).filter(s => s.md)
  }
  doc.parts = doc.parts.filter(p => p.sections.length)
  return doc
}

/** One line without its review marks; null = leave the line out */
function clean(line: string): string | null {
  let l = line.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (_, p: string) => p.split('/').pop() ?? p)
  l = l.replace(/\s*\*\((new|draft|approved|for\s)[^)]*\)\*/gi, '')
  if (/^\s*(- )?\*\*To (fill|decide)\b/i.test(l) || /\*\*To fill\*\*/i.test(l)) return null
  l = l.replace(/\s*\*\*To (fill|decide)[^*]*\*\*.*$/i, '')
  if (/^\s*- \[[ x]\]/i.test(l)) return null
  if (/^\*(?!\*).*\*$/.test(l.trim())) return null // an italic note for reviewers
  return l
}

/** Table rows whose value (last cell) came out empty are left out */
function dropEmptyRows(md: string): string {
  return md.split('\n').filter(l => {
    if (!/^\|.*\|\s*$/.test(l) || /^\|(\s*:?-+:?\s*\|)+\s*$/.test(l)) return true
    const cells = l.trim().slice(1, -1).split('|').map(c => c.trim())
    return cells.length < 2 || !!cells[0] === false || !!cells[cells.length - 1].replace(/\(\s*nights\)/, '').trim()
  }).join('\n')
}
