import { STAY_SETTINGS, type StaySettings } from './config'

const cents = (n: number) => Math.round(n * 100) / 100

/** The deposit for a total: the community's maximum, or its percent of the total, whichever is less ($500 or 50%) */
export function defaultDeposit(total: number, rule: StaySettings['deposit'] = STAY_SETTINGS?.deposit ?? { max: 500, percent: 50 }): number {
  if (!(total > 0)) return 0
  return cents(Math.min(rule.max, (total * rule.percent) / 100))
}

/** Extra charges (food, laundry, other) added up */
export const chargesTotal = (charges: { amount: number | string }[] = []) => cents(charges.reduce((s, c) => s + Number(c.amount || 0), 0))

/** What is still to pay: the total plus extra charges, after the checked payments. Null before there's a total or a
 *  charge. Deposit paid / Fully paid still follow the total alone (stay_payment_check) */
export function balanceDue(total: number | null, checked: { amount: number | null; checked_at: string | null }[], charges: { amount: number | string }[] = []): number | null {
  if (total === null && !charges.length) return null
  const paid = checked.filter(p => p.checked_at).reduce((s, p) => s + (p.amount ?? 0), 0)
  return cents(Math.max(0, (total ?? 0) + chargesTotal(charges) - paid))
}

/** Nights between two YYYY-MM-DD dates */
export function nights(checkIn: string | null, checkOut: string | null): number | null {
  if (!checkIn || !checkOut) return null
  const n = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000)
  return n > 0 ? n : null
}
