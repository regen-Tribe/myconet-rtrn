/**
 * Other dates a guest asks for on a booked stay (Change your dates on their private link; Sonia, 8 Dec 2026). The guest
 * asks, the team approves (stay_change_dates moves the stay and its room) or declines; the nights aren't held meanwhile.
 * Not a server file: the guest's page, the stay page and the routes share it.
 */
import type { Stage } from './stages'
import type { StayRow } from './types'
import { stayPrice, type PricedRoom, type PriceOptions } from './work-trade'

/** Booked and paid for, through On site: before that, the guest changes their request or finishes booking instead */
export const CAN_ASK_DATES: Stage[] = ['deposit_paid', 'fully_paid', 'arriving', 'on_site']

export interface AskedDates { checkIn: string; checkOut: string; at: string | null; note: string | null }

/** What the booker asked for, or null when nothing is waiting */
export function askedOf(s: Pick<StayRow, 'asked_check_in' | 'asked_check_out' | 'asked_at' | 'asked_note'>): AskedDates | null {
  if (!s.asked_check_in || !s.asked_check_out) return null
  return { checkIn: s.asked_check_in, checkOut: s.asked_check_out, at: s.asked_at ?? null, note: s.asked_note ?? null }
}

export interface PriceInputs {
  place: PricedRoom | null
  rooms: PricedRoom[]
  adults: number
  hours: number | null | undefined
  opts?: PriceOptions
}

/**
 * What the new dates change in the price: the whole stay priced again with the new dates (months, then weeks, then
 * nights; the long-stay discount; work-trade; VAT: lib/work-trade.ts › stayPrice), minus the same for the old dates.
 * Never the extra nights alone, which would miss a stay crossing into a month or a discount. Whole money; null when
 * the place has no prices.
 */
export function priceChange(p: PriceInputs, from: { checkIn: string | null; checkOut: string | null }, to: { checkIn: string; checkOut: string }): number | null {
  const was = stayPrice(p.place, p.rooms, p.adults, from.checkIn, from.checkOut, p.hours, p.opts)
  const now = stayPrice(p.place, p.rooms, p.adults, to.checkIn, to.checkOut, p.hours, p.opts)
  if (!was || !now) return null
  return Math.round(now.total - was.total)
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Whether these dates can be asked for: both days, leaving after arriving, at most a year; not in the past; while on
 * site the arrival stays as it was (they're here) and leaving is today or later. An error in guest words, or null.
 */
export function askError(s: Pick<StayRow, 'stage' | 'check_in' | 'check_out'> & { arrived_at?: string | null }, checkIn: string, checkOut: string, today: string): string | null {
  if (!DAY.test(checkIn) || !DAY.test(checkOut)) return 'Pick the day you arrive and the day you leave.'
  if (checkIn >= checkOut) return 'The day you leave is after the day you arrive.'
  if (Date.parse(checkOut) - Date.parse(checkIn) > 366 * 86400000) return 'Pick a stay of a year at most. For longer, write to the team.'
  if (checkIn === s.check_in && checkOut === s.check_out) return 'Those are your dates already.'
  // On site but not confirmed yet (Arrived?: the daily job moved them on their arrival day): a delayed flight can still
  // move the arrival (the review of 9 Dec)
  if (s.stage === 'on_site' && s.arrived_at !== null) {
    if (checkIn !== s.check_in) return "You're here already, so only the day you leave can change."
    if (checkOut < today) return 'Pick today or a later day to leave.'
  } else if (checkIn < today) return 'Pick a day from today on.'
  return null
}
