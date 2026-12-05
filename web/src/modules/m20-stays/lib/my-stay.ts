/**
 * The signed-in person's current or next stay (Sonia, 28 Nov: "for portal members that are not booked for a stay - we
 * should have a button to 'stay with us'"): the Dashboard and the menu show Your stay when there is one, else Stay
 * with us. Read with the person's own session: RLS (private.my_stay) lets them read only the stays they're on. Server only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/core/lib/supabase/service'
import { balanceDue } from './deal'
import { dates, money, todayKey } from './show'
import { OPEN, type Stage } from './stages'

export interface MyStay {
  id: string
  stage: Stage
  checkIn: string | null
  checkOut: string | null
  room: string | null
  /** Their own row on the stay, to open their private page */
  personId: string | null
  /** Confirmed: the room is held until then for Finish booking */
  holdUntil?: string | null
  /** Booked, and they're the one who pays: what is still to pay, as their private page says it (0 while the team
   *  checks a payment they said they made). Null when there's nothing for them to pay */
  due?: number | null
  currency?: string
}

/** Booked: the deposit is in, so what's left is "the rest" (the private page's Pay the rest) */
const BOOKED: Stage[] = ['deposit_paid', 'fully_paid', 'arriving']

/**
 * What the booker still has to pay on a booked stay, the private page's own sum (book/private-server.ts: the total
 * plus extra charges, less checked payments). Payments and charges are the team's to read, so this uses the service
 * client, only after the person's own session has read the stay (RLS) and only for the one who booked it.
 */
async function dueFor(stay: { id: string; total_amount: number | null }): Promise<number | null> {
  try {
    const service = createServiceClient()
    const [{ data: payments }, { data: charges }] = await Promise.all([
      service.from('stay_payments').select('amount, claimed_at, checked_at').eq('stay_id', stay.id),
      service.from('stay_charges').select('amount').eq('stay_id', stay.id),
    ])
    // They said they paid and the team hasn't checked it yet: nothing to ask of them now
    if ((payments ?? []).some(p => p.claimed_at && !p.checked_at)) return 0
    return balanceDue(stay.total_amount === null ? null : Number(stay.total_amount),
      (payments ?? []).map(p => ({ amount: p.amount === null ? null : Number(p.amount), checked_at: p.checked_at as string | null })), charges ?? [])
  } catch {
    return null // the button still says where the stay stands
  }
}

export async function loadMyStay(supabase: SupabaseClient, userId: string): Promise<MyStay | null> {
  const [{ data: people }, { data: booked }] = await Promise.all([
    supabase.from('stay_people').select('id, stay_id, is_booker').eq('profile_id', userId).limit(30),
    supabase.from('stays').select('id').eq('booker_id', userId).limit(30),
  ])
  const ids = [...new Set([...(people ?? []).map(p => p.stay_id as string), ...(booked ?? []).map(s => s.id as string)])]
  if (!ids.length) return null
  const today = todayKey()
  const { data: stays } = await supabase.from('stays').select('id, stage, check_in, check_out, item_id, hold_until, booker_id, total_amount, currency, booked_before').in('id', ids).in('stage', OPEN)
  const next = (stays ?? [])
    .filter(s => !s.check_out || s.check_out >= today)
    .sort((a, b) => (a.check_in ?? '9999').localeCompare(b.check_in ?? '9999'))[0]
  if (!next) return null
  const { data: item } = next.item_id ? await supabase.from('booking_items').select('name').eq('id', next.item_id).maybeSingle() : { data: null }
  const mine = (people ?? []).find(p => p.stay_id === next.id)
  // Money booked before the portal kept stays is in the team's sheet: nothing to ask for here
  const pays = BOOKED.includes(next.stage as Stage) && !next.booked_before && (next.booker_id === userId || !!mine?.is_booker)
  return {
    id: next.id, stage: next.stage as Stage, checkIn: next.check_in, checkOut: next.check_out, room: item?.name ?? null,
    personId: mine?.id ?? null,
    holdUntil: (next as { hold_until?: string | null }).hold_until ?? null,
    due: pays ? await dueFor(next) : null, currency: next.currency ?? undefined,
  }
}

/** Where it stands, in the guest's words (the same as their private page, StayStatus) */
export function myStayLine(s: MyStay): { label: string; line: string } {
  const when = s.checkIn ? dates(s.checkIn, s.checkOut) : 'Dates to agree'
  const where = [when, s.room].filter(Boolean).join(' · ')
  switch (s.stage) {
    case 'lead': case 'new': case 'talking': case 'call_booked': return { label: 'Request sent', line: where }
    case 'waiting_list': return { label: 'On the waiting list', line: where }
    case 'confirmed': return { label: 'Confirmed: finish booking', line: where }
    case 'on_site': return { label: "You're here", line: where }
    default: return { label: "You're coming", line: where }
  }
}

/**
 * Which buttons someone sees (Sonia, 28 Nov: "it is a button, should show up as such. And for people that have not
 * joined there should also be a button prompting them too. People that joined but are not currently booked to stay
 * should see the stay with us button"):
 * - visitor, or explorer (hasn't finished joining): Join the portal (primary) and Stay with us
 * - joined (joining member and up), no current or upcoming stay: Stay with us (primary)
 * - joined with a stay: Your stay (with its dates), never Stay with us
 * Staff are members here, by their own stays.
 */
export interface StayCta {
  who: 'visitor' | 'explorer' | 'member'
  /** Your stay: its dates, and where it stands in the guest's words (stayTag) */
  stay: { line: string; tag: string; tone: StayTone } | null
}

export function stayCta(signedIn: boolean, joined: boolean, stay: MyStay | null): StayCta {
  if (!signedIn) return { who: 'visitor', stay: null }
  if (!stay) return { who: joined ? 'member' : 'explorer', stay: null }
  return { who: joined ? 'member' : 'explorer', stay: { line: stay.checkIn ? shortDates(stay.checkIn, stay.checkOut) : '', ...stayTag(stay) } }
}

export type StayTone = 'wait' | 'act' | 'good'
/**
 * Where a stay is, as a short tag on Your stay (Sonia, 28 Nov: "here 'your stay' should indicate it is pending
 * approval"): guest words by phase, never the team's statuses (handover §6). Confirmed asks them to finish booking,
 * and a booked stay with money still to pay says how much (Sonia, 5 Dec: "there is an action to be performed… pay
 * money - so it should be clearly indicated").
 */
export function stayTag(s: Pick<MyStay, 'stage' | 'holdUntil' | 'due' | 'currency'>): { tag: string; tone: StayTone } {
  // Booked with money still to pay: the same words as the private page's main button, as the thing to do
  if (s.due && s.due > 0 && BOOKED.includes(s.stage)) return { tag: `Pay the rest · ${money(s.due, s.currency)}`, tone: 'act' }
  switch (s.stage) {
    case 'lead': case 'new': case 'talking': case 'call_booked': return { tag: 'Request sent', tone: 'wait' }
    case 'waiting_list': return { tag: 'On the waiting list', tone: 'wait' }
    case 'confirmed': return { tag: s.holdUntil ? `Finish your booking by ${shortDay(s.holdUntil)}` : 'Finish your booking', tone: 'act' }
    case 'on_site': return { tag: "You're here", tone: 'good' }
    default: return { tag: "You're coming", tone: 'good' }
  }
}
const shortDay = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: process.env.NEXT_PUBLIC_COMMUNITY_TIME_ZONE || 'UTC' })

/** "10–24 Jan", or "28 Jan – 3 Feb": short enough for a button in the menu */
function shortDates(a: string, b: string | null): string {
  const f = (d: string, month: boolean) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', month ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', timeZone: 'UTC' })
  if (!b) return `from ${f(a, true)}`
  return a.slice(0, 7) === b.slice(0, 7) ? `${f(a, false)}–${f(b, true)}` : `${f(a, true)} – ${f(b, true)}`
}
