/**
 * Each person's one next action (Admin › Stays), shared by the rows (the primary button) and Today (the list of those
 * actions that are due now). Not a client file, so the server page can use it too.
 *
 * The order: Check payment ("I paid" or Wise saw money) · Confirm arrival (Arrived?: the daily job moved them On site) · Answer the dates they asked for · Reply on WhatsApp / by email (a new request) · Link not opened:
 * send again (sent 2+ days ago, not opened, before arrival) · the late next step · Confirm (admins, Talking / Call booked / Waiting list
 * with a room and dates) · Send the Finish booking link (approved, not opened), else ask about the deposit · Remind about the balance · the next step set ·
 * Set a next step (an open request with none) · Open.
 */
import { CAN_ASK_DATES } from '../lib/asked-dates'
import { addDays, dates } from '../lib/show'
import type { Stage } from '../lib/stages'
import type { StayAccess } from '../lib/types'
import type { ContactRow } from './contacts-server'

export type ActionKey = 'wa' | 'call' | 'sms' | 'email' | 'meet' | 'note' | 'next' | 'stage' | 'confirm' | 'decline' | 'check' | 'link' | 'arrived' | 'dates' | 'open'
export interface NextAction {
  key: ActionKey
  label: string
  /** Due today: what Today lists */
  now: boolean
}

const EARLY: Stage[] = ['talking', 'call_booked', 'waiting_list']
const OPEN: Stage[] = ['lead', 'new', 'talking', 'call_booked', 'waiting_list', 'confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site']

/** A booked stay (Approved, Deposit paid, Fully paid, Ready to arrive) whose last night has passed and nobody marked arrived */
export const datesOver = (s: { stage: Stage; checkOut: string | null }, today: string) =>
  ['confirmed', 'deposit_paid', 'fully_paid', 'arriving'].includes(s.stage) && !!s.checkOut && s.checkOut <= today

export function nextAction(r: ContactRow, c: { access: StayAccess; today?: string }): NextAction {
  const s = r.stay
  const today = c.today ?? new Date().toISOString().slice(0, 10)
  // No WhatsApp ("I don't have WhatsApp. This is my phone number"): the same steps by call or text
  const talk: NextAction['key'] = r.noWhatsapp ? 'call' : 'wa'
  const by = (wa: string, call: string) => (r.noWhatsapp ? call : wa)
  if (!s) return r.email ? { key: 'email', label: 'Email', now: false } : { key: 'open', label: 'Open', now: false }
  // A companion's row: the booker's row carries the stay's actions (the review of 9 Dec: a companion was asked on WhatsApp
  // for the agreements only the booker signs, and one request counted twice)
  if (!s.isBooker) return r.nextStep ? { key: 'next', label: `Next step: ${r.nextStep}`, now: false } : { key: 'open', label: 'Open', now: false }
  if (r.toCheck) return c.access.admin ? { key: 'check', label: 'Check payment', now: true } : { key: 'open', label: 'See the payment', now: false }
  // Booked, never marked arrived, and the last night has passed (the click-test of 9 Dec: an Approved stay a week over still
  // said Confirm arrival and offered the Finish booking link): the team says whether they came (Confirm arrival, then
  // Departed the next morning) or not (Cancelled)
  // Marked On site by the team (they live here): no arrival to confirm and no dates to close, whatever the stay says
  const here = r.presence?.kind === 'on_site'
  if (here && (datesOver(s, today) || (s.stage === 'confirmed' && !!s.checkIn && s.checkIn <= today))) return r.nextStep ? { key: 'next', label: `Next step: ${r.nextStep}`, now: false } : { key: 'open', label: 'Open', now: false }
  if (datesOver(s, today)) return c.access.admin ? { key: 'open', label: 'Dates over: did they come?', now: true } : { key: 'open', label: 'Open', now: false }
  // Their arrival day came and the daily job moved them On site: the team says they're really here (Sonia, 8 Dec)
  // Approved whose arrival day came without the deposit: the team decides, starting with whether they're here
  if (s.stage === 'confirmed' && s.checkIn && s.checkIn <= today && c.access.admin) return { key: 'arrived', label: 'Confirm arrival', now: true }
  if (s.status === 'arrived_unconfirmed' && c.access.admin) return { key: 'arrived', label: 'Confirm arrival', now: true }
  // They asked for other dates on their private link (Change your dates): the nights aren't held, so answer today
  if (s.askedDates && CAN_ASK_DATES.includes(s.stage) && c.access.admin) return { key: 'dates', label: `Answer: ${dates(s.askedDates.checkIn, s.askedDates.checkOut)}`, now: true }
  // A lead (added by hand from a DM): keep the conversation going until there's a request
  if (s.stage === 'lead' && !r.nextStep) return r.phone ? { key: talk, label: by('Message on WhatsApp', 'Call or text'), now: false } : r.email ? { key: 'email', label: 'Email', now: false } : { key: 'next', label: 'Set a next step', now: false }
  if (s.stage === 'new') return r.phone ? { key: talk, label: by('Reply on WhatsApp', 'Call or text them'), now: true } : r.email ? { key: 'email', label: 'Reply by email', now: true } : { key: 'open', label: 'Open', now: true }
  if (r.needs.includes('link') && r.email) return { key: 'link', label: 'Link not opened: send again', now: true }
  if (s.missing.length) return r.phone ? { key: talk, label: `Ask for the ${s.missing[0]}`, now: true } : { key: 'open', label: `Missing: ${s.missing.join(', ')}`, now: true }
  if (r.needs.includes('overdue')) return { key: 'next', label: `Next step: ${r.nextStep}`, now: true }
  if (EARLY.includes(s.stage) && c.access.admin && s.canConfirm) return { key: 'confirm', label: 'Approve', now: true }
  if (s.stage === 'confirmed' && s.isBooker) {
    // Due when the hold runs out tomorrow, or they arrive within 3 days with no deposit yet
    const soon = (!!s.holdUntil && s.holdUntil.slice(0, 10) <= addDays(today, 1)) || r.needs.includes('deposit')
    // Not opened, not agreed: the link is what's missing
    if (!s.agreed && !s.linkOpened && r.email) return { key: 'link', label: 'Email the Finish booking link', now: soon }
    // They opened it (or agreed) but the deposit isn't in: ask them, not the link again (the coordinator's re-test:
    // STAY-8665 had agreed and opened its link and still showed "Send the Finish booking link")
    if (r.phone) return { key: talk, label: by('Ask about the deposit on WhatsApp', 'Call about the deposit'), now: soon }
    if (r.email) return { key: 'link', label: 'Remind about the deposit', now: soon }
  }
  if (['deposit_paid', 'arriving'].includes(s.stage) && (s.due ?? 0) > 0 && r.email && s.isBooker) {
    return { key: 'link', label: 'Remind them what’s still to pay', now: !!s.checkIn && s.checkIn <= addDays(today, 14) }
  }
  // The guest's "You're coming!" email promises a message two days before they arrive: the daily job makes the stay
  // Arriving then, and this asks the team to send it (once a next step is set, that one shows instead)
  if (s.stage === 'arriving' && !r.nextStep && r.phone) return { key: talk, label: by('Ask about their arrival on WhatsApp', 'Call about their arrival'), now: true }
  if (r.nextStep) return { key: 'next', label: `Next step: ${r.nextStep}`, now: false }
  if (OPEN.includes(s.stage) && (!s.checkOut || s.checkOut >= today)) return { key: 'next', label: 'Set a next step', now: EARLY.includes(s.stage) }
  return { key: 'open', label: 'Open', now: false }
}

/**
 * What "Email their link" sends for a row, named by what goes out (the review of 9 Dec: one action had five names and
 * none said which email). Mirrors the send-link route; null when it sends nothing (On site, over, a lead from a DM)
 */
export function linkEmail(r: ContactRow): string | null {
  const s = r.stay
  if (!s || !r.email || !s.isBooker || ['left', 'not_coming', 'on_site'].includes(s.stage)) return null
  if (s.checkOut && s.checkOut <= (new Date().toISOString().slice(0, 10))) return null
  if (s.stage === 'lead' && !s.application) return null
  if (s.stage === 'confirmed') return r.toCheck ? 'Email “Almost booked”' : 'Email the Finish booking link'
  if (['deposit_paid', 'fully_paid', 'arriving'].includes(s.stage)) return (s.due ?? 0) > 0 && !r.toCheck && s.status !== 'booked_before' ? 'Email what’s still to pay' : 'Email “You’re coming!”'
  return s.application && !s.checkIn ? 'Email their application link' : 'Email their request link'
}

/**
 * Needs action: what the Needs action chip, the Contacts tab's number and the row's highlight all count (the review of
 * 9 Dec: five different counts). A need flag, or a next action due now (Confirm arrival, Answer dates, Approve…)
 */
export const needsAction = (r: ContactRow, c: { access: StayAccess; today?: string }) => r.needs.length > 0 || nextAction(r, c).now

/** How soon an action matters, for Today's order */
export const URGENCY: Record<ActionKey, number> = { check: 0, arrived: 1, dates: 1, wa: 1, call: 1, sms: 1, email: 2, link: 3, confirm: 4, next: 5, meet: 6, note: 7, stage: 7, decline: 8, open: 9 }

/** Today: every row whose next action is due now, the most urgent first */
export function todayRows(rows: ContactRow[], access: StayAccess, today: string): ContactRow[] {
  return rows.map(r => ({ r, a: nextAction(r, { access, today }) })).filter(x => x.a.now)
    .sort((x, y) => URGENCY[x.a.key] - URGENCY[y.a.key] || (x.r.nextStepOn ?? '9999').localeCompare(y.r.nextStepOn ?? '9999'))
    .map(x => x.r)
}
