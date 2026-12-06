/**
 * What a stay costs with work-trade (Sonia, 28 Nov: "let's use 20 usd a day for volunteers for now everywhere for 20h
 * of work for food (full dorm bed exchange) and we can align with the hospitality lead tomorrow"). From `stays.food.fromHours` hours a
 * week (20) the hours pay for a dorm bed in full and the person pays `stays.food.perDay` (USD 20) a day for food:
 *   a dorm bed → food only; any other place → its price less a dorm bed's price, plus the food.
 * Under `fromHours` (Sonia, 29 Nov: the discount jumps every few hours, not by the hour):
 * every full `stays.food.everyHours` hours a week take `offPerMonth` off the price, pro rata by nights (a
 * month is 30 nights): with everyHours 5 and offPerMonth X, 5–9 hours take X a month, 10–14 take 2X, 15–19 take 3X. It replaces the old "10% off for 5
 * hours a week". One function, so the wizard, the private page, Admin and the emails say the same number; the team
 * still confirms the total.
 *
 * Sonia, 4 Dec (instance/log/2026-12-04-questions-for-alban.md):
 * - The dorm bed for the hours only on a stay of `food.fromNights` nights or more (a month). A shorter stay pays the
 *   place's price less the every-5-hours discount, its hours counted up to `fromHours` (20 h: 4 steps), so more hours
 *   never cost more.
 * - Two adults who both do the full hours both count: two dorm beds off, food for two, never less than their food
 *   (`workers`: a stay stores one hours figure today, so callers pass 1 until it can say "both of us").
 * - An apprentice pays `stays.apprentice.perMonth` (food included), only once the team sets the stay's type to
 *   Apprentice (stay_staff.guest_type): the form never makes anyone one.
 */
import { estimateStay, ratesFor, STAY_RULES, type StayEstimate, type StayPrices } from '@/modules/m15-bookings/lib/pricing'
import { STAY_SETTINGS, type StaySettings } from './config'

export interface PricedRoom { tags: string[]; prices: StayPrices | null }
export interface StayPrice {
  /** The total to show */
  total: number
  /** The plain estimate, without work-trade */
  base: StayEstimate
  /** Set when work-trade applies: the food for the stay and what the hours take off; `people`: adults on it (1 or 2) */
  workTrade: { food: number; perDay: number; credit: number; dorm: boolean; people: number } | null
  /** Under the work-trade hours (or a stay too short for the dorm bed): what their hours take off, else null */
  hoursOff: HoursOff | null
  /** Set when the team made the stay an apprentice's: their monthly price, and the total is that for the dates */
  apprentice: { perMonth: number } | null
}

/** What changes the price beyond the place, the dates and the hours */
export interface PriceOptions {
  /** The team's type for the stay (stay_staff.guest_type): only 'apprentice' changes the price */
  guestType?: string | null
  /** Adults who each do the full hours (1 or 2, never more than the adults). Default 1 */
  workers?: number
}

export interface HoursOff {
  /** Off the whole stay */
  amount: number
  /** Off a month at their hours (steps × offPerMonth) */
  perMonth: number
  /** The hours a week that count (a multiple of everyHours: 5, 10, 15) */
  hours: number
}

/** A month, for the monthly discount pro rata */
const MONTH_NIGHTS = 30

/** The stay is long enough for the dorm bed in exchange (`food.fromNights`; 0 = any length) */
export function longEnough(nights: number, rule: StaySettings['food'] | undefined = STAY_SETTINGS?.food): boolean {
  return !rule?.fromNights || nights >= rule.fromNights
}

/**
 * What their hours take off under the work-trade hours: every full `everyHours` a week, `offPerMonth` a month, pro
 * rata by nights. On a stay too short for the dorm bed, full hours count as `fromHours` (Sonia, 4 Dec: shorter stays
 * pay the normal price; the discount still applies). Null when it's off, under the first step, or where the dorm bed
 * rule takes over.
 */
export function hoursOff(hours: number | null | undefined, nights: number, rule: StaySettings['food'] | undefined = STAY_SETTINGS?.food): HoursOff | null {
  if (!rule?.everyHours || !rule.offPerMonth || !hours || nights <= 0) return null
  const full = rule.perDay > 0 && hours >= rule.fromHours
  if (full && longEnough(nights, rule)) return null
  const steps = Math.floor((full ? rule.fromHours : hours) / rule.everyHours)
  if (steps < 1) return null
  const perMonth = steps * rule.offPerMonth
  return { amount: Math.round(perMonth * nights / MONTH_NIGHTS * 100) / 100, perMonth, hours: steps * rule.everyHours }
}

/** "USD X off a month for every N hours a week": the rule in words, or null when it's off */
export function hoursOffLine(fmt: (n: number) => string): string | null {
  const r = STAY_SETTINGS?.food
  return r?.everyHours && r.offPerMonth ? `${fmt(r.offPerMonth)} off a month for every ${r.everyHours} hours a week` : null
}

const WORK_TRADE = () => (STAY_SETTINGS?.food.perDay ?? 0) > 0 ? STAY_SETTINGS!.food : null

/** Food a day for someone on work-trade (0: off) */
export function foodPerDay(): number { return WORK_TRADE()?.perDay ?? 0 }

/** From how many hours a week the dorm bed is in exchange (null: work-trade pricing is off) */
export function workTradeHours(): number | null { return WORK_TRADE()?.fromHours ?? null }

/** From how many nights the dorm bed is in exchange (0: any length) */
export function workTradeNights(): number { return WORK_TRADE()?.fromNights ?? 0 }

/** A length in words: 28–31 nights is "a month", whole weeks are weeks, else nights */
export function lengthWords(nights: number): string {
  if (nights >= 28 && nights <= 31) return 'a month'
  if (nights >= 56 && nights <= 62) return 'two months'
  if (nights % 7 === 0) return nights === 7 ? 'a week' : `${nights / 7} weeks`
  return `${nights} nights`
}

/** ", on a stay of a month or more" when the dorm bed needs a length; '' when any length will do */
export function workTradeLength(): string {
  const n = workTradeNights()
  return n > 1 ? `, on a stay of ${lengthWords(n)} or more` : ''
}

/** The line for the hours question and the notes */
export function workTradeLine(fmt: (n: number) => string): string | null {
  const w = WORK_TRADE()
  return w ? `From ${w.fromHours} hours a week${workTradeLength()}, a dorm bed is yours in exchange: you pay only ${fmt(w.perDay)} a day for food.` : null
}

/** The apprentice price is on (stays.apprentice.perMonth) */
export function apprenticePerMonth(): number { return STAY_SETTINGS?.apprentice.perMonth ?? 0 }

/** The apprentice program's page, for "Want to become an apprentice?" (null: no link) */
export function apprenticeUrl(): string | null { return STAY_SETTINGS?.apprentice.url || null }

/** The booking offers the apprentice program's own short application (stays.apprentice.summary set; Sonia, 6 Dec) */
export function apprenticeProgram(): NonNullable<typeof STAY_SETTINGS>['apprentice'] | null {
  const a = STAY_SETTINGS?.apprentice
  return a?.summary ? a : null
}

/** The team made this stay an apprentice's, and apprentices have a price */
export function isApprentice(guestType: string | null | undefined): boolean {
  return guestType === 'apprentice' && apprenticePerMonth() > 0
}

/** No VAT and no long-stay discount on the apprentice price: it's the contribution, food included */
const FLAT = () => ({ ...STAY_RULES, vatPercent: 0, longStay: [] })

/** The cheapest dorm bed's prices among these places (what the hours pay for) */
export function dormPrices(rooms: PricedRoom[]): StayPrices | null {
  const dorms = rooms.filter(r => r.tags.includes('dorm-bed') && r.prices)
  const night = (p: StayPrices) => p.night ?? (p.week !== undefined ? p.week / 7 : p.month !== undefined ? p.month / 30 : Infinity)
  return dorms.map(r => r.prices!).sort((a, b) => night(a) - night(b))[0] ?? null
}

export function stayPrice(place: PricedRoom | null, rooms: PricedRoom[], adults: number, checkIn: string | null, checkOut: string | null, hours: number | null | undefined, opts: PriceOptions = {}): StayPrice | null {
  if (!place?.prices || !checkIn || !checkOut) return null
  const from = new Date(`${checkIn.slice(0, 10)}T00:00`), to = new Date(`${checkOut.slice(0, 10)}T00:00`)
  const base = estimateStay(ratesFor(place.prices, adults), from, to)
  if (!base) return null
  // An apprentice the team approved: the monthly price, whatever the place (the form can't set this)
  if (isApprentice(opts.guestType)) {
    const perMonth = apprenticePerMonth()
    const ap = estimateStay({ month: perMonth }, from, to, FLAT())
    if (ap) return { total: ap.total, base, workTrade: null, hoursOff: null, apprentice: { perMonth } }
  }
  const w = WORK_TRADE()
  const dorm = dormPrices(rooms)
  const dormEst = dorm ? estimateStay(ratesFor(dorm, 1), from, to) : null
  if (!w || !hours || hours < w.fromHours || !dormEst || !longEnough(base.nights, w)) {
    const off = hoursOff(hours, base.nights)
    const amount = off ? Math.min(off.amount, base.total) : 0
    return { total: base.total - amount, base, workTrade: null, hoursOff: off ? { ...off, amount } : null, apprentice: null }
  }
  // Each adult on work-trade: a dorm bed off and their food; never less than their food
  const people = Math.max(1, Math.min(Math.round(opts.workers ?? 1), 2, Math.max(1, adults)))
  const food = w.perDay * base.nights * people
  const isDorm = place.tags.includes('dorm-bed')
  const total = isDorm ? food : Math.max(food, base.total - dormEst.total * people + food)
  return { total, base, workTrade: { food, perDay: w.perDay, credit: base.total - total, dorm: isDorm, people }, hoursOff: null, apprentice: null }
}

/**
 * Work-trade for one row of People and the side panel (Sonia, 28 Nov: "do we know if these people are volunteering and
 * how many hours a week?"): whether their hours cover a dorm bed and the food that leaves them to pay. What a nicer
 * place costs on top comes from stayPrice (it needs the places' prices); this is the part every stay shares.
 */
export interface WorkTrade {
  /** Their hours pay for a dorm bed (stays.food.fromHours, 20, or more a week) */
  covered: boolean
  /** Food a day, when covered */
  perDay: number
  /** Food for the whole stay (perDay × nights), when covered and the nights are known */
  food: number | null
  /** The hours a week that cover a dorm bed (20) */
  fromHours: number
  /** The full hours, but the stay is shorter than `food.fromNights`: the place's price less the hours discount */
  short: boolean
}

export function workTradeOf(
  hoursPerWeek: number | null | undefined,
  nights: number | null | undefined,
  rule: StaySettings['food'] | undefined = STAY_SETTINGS?.food,
): WorkTrade {
  const fromHours = rule?.fromHours && rule.fromHours > 0 ? rule.fromHours : 20
  const perDay = rule?.perDay && rule.perDay > 0 ? rule.perDay : 0
  const full = (hoursPerWeek ?? 0) >= fromHours
  // Without dates the length can't be told: the hours decide, as before
  const short = full && nights !== null && nights !== undefined && nights > 0 && !longEnough(nights, rule)
  const covered = full && !short
  return { covered, perDay, food: covered && perDay > 0 && nights ? Math.round(perDay * nights * 100) / 100 : null, fromHours, short }
}
