/**
 * What a stay costs with work-trade (Sonia, 28 Nov: "let's use 20 usd a day for volunteers for now everywhere for 20h
 * of work for food (full dorm bed exchange) and we can align with the hospitality lead tomorrow"). From `stays.food.fromHours` hours a
 * week (20) the hours pay for a dorm bed in full and the person pays `stays.food.perDay` (USD 20) a day for food:
 *   a dorm bed → food only; any other place → its price less a dorm bed's price, plus the food.
 * Under 20 hours nothing changes yet (the "10% for 5 hours" note is still only a note). One function, so the wizard,
 * the private page, Admin and the emails say the same number; the team still confirms the total.
 */
import { estimateStay, ratesFor, type StayEstimate, type StayPrices } from '@/modules/m15-bookings/lib/pricing'
import { STAY_SETTINGS, type StaySettings } from './config'

export interface PricedRoom { tags: string[]; prices: StayPrices | null }
export interface StayPrice {
  /** The total to show */
  total: number
  /** The plain estimate, without work-trade */
  base: StayEstimate
  /** Set when work-trade applies: the food for the stay and what the hours take off */
  workTrade: { food: number; perDay: number; credit: number; dorm: boolean } | null
}

const WORK_TRADE = () => (STAY_SETTINGS?.food.perDay ?? 0) > 0 ? STAY_SETTINGS!.food : null

/** Food a day for someone on work-trade (0: off) */
export function foodPerDay(): number { return WORK_TRADE()?.perDay ?? 0 }

/** From how many hours a week the dorm bed is in exchange (null: work-trade pricing is off) */
export function workTradeHours(): number | null { return WORK_TRADE()?.fromHours ?? null }

/** The line for the hours question and the notes */
export function workTradeLine(fmt: (n: number) => string): string | null {
  const w = WORK_TRADE()
  return w ? `From ${w.fromHours} hours a week a dorm bed is yours in exchange: you pay only ${fmt(w.perDay)} a day for food.` : null
}

/** The cheapest dorm bed's prices among these places (what the hours pay for) */
export function dormPrices(rooms: PricedRoom[]): StayPrices | null {
  const dorms = rooms.filter(r => r.tags.includes('dorm-bed') && r.prices)
  const night = (p: StayPrices) => p.night ?? (p.week !== undefined ? p.week / 7 : p.month !== undefined ? p.month / 30 : Infinity)
  return dorms.map(r => r.prices!).sort((a, b) => night(a) - night(b))[0] ?? null
}

export function stayPrice(place: PricedRoom | null, rooms: PricedRoom[], adults: number, checkIn: string | null, checkOut: string | null, hours: number | null | undefined): StayPrice | null {
  if (!place?.prices || !checkIn || !checkOut) return null
  const from = new Date(`${checkIn.slice(0, 10)}T00:00`), to = new Date(`${checkOut.slice(0, 10)}T00:00`)
  const base = estimateStay(ratesFor(place.prices, adults), from, to)
  if (!base) return null
  const w = WORK_TRADE()
  const dorm = dormPrices(rooms)
  const dormEst = dorm ? estimateStay(ratesFor(dorm, 1), from, to) : null
  if (!w || !hours || hours < w.fromHours || !dormEst) return { total: base.total, base, workTrade: null }
  const food = w.perDay * base.nights
  const isDorm = place.tags.includes('dorm-bed')
  const total = isDorm ? food : Math.max(food, base.total - dormEst.total + food)
  return { total, base, workTrade: { food, perDay: w.perDay, credit: base.total - total, dorm: isDorm } }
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
}

export function workTradeOf(
  hoursPerWeek: number | null | undefined,
  nights: number | null | undefined,
  rule: StaySettings['food'] | undefined = STAY_SETTINGS?.food,
): WorkTrade {
  const fromHours = rule?.fromHours && rule.fromHours > 0 ? rule.fromHours : 20
  const perDay = rule?.perDay && rule.perDay > 0 ? rule.perDay : 0
  const covered = (hoursPerWeek ?? 0) >= fromHours
  return { covered, perDay, food: covered && perDay > 0 && nights ? Math.round(perDay * nights * 100) / 100 : null, fromHours }
}
