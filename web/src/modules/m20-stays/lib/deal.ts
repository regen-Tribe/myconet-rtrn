import { STAY_SETTINGS, type StaySettings } from './config'

const cents = (n: number) => Math.round(n * 100) / 100

/** The deposit for a total: the community's maximum, or its percent of the total, whichever is less ($500 or 50%) */
export function defaultDeposit(total: number, rule: StaySettings['deposit'] = STAY_SETTINGS?.deposit ?? { max: 500, percent: 50 }): number {
  if (!(total > 0)) return 0
  return cents(Math.min(rule.max, (total * rule.percent) / 100))
}

/** What is still to pay, after the checked payments */
export function balanceDue(total: number | null, checked: { amount: number | null; checked_at: string | null }[]): number | null {
  if (total === null) return null
  const paid = checked.filter(p => p.checked_at).reduce((s, p) => s + (p.amount ?? 0), 0)
  return cents(Math.max(0, total - paid))
}

/** Nights between two YYYY-MM-DD dates */
export function nights(checkIn: string | null, checkOut: string | null): number | null {
  if (!checkIn || !checkOut) return null
  const n = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000)
  return n > 0 ? n : null
}
