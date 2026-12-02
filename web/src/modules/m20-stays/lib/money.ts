/**
 * A stay's money in one breakdown, the same wherever the team reads it (Sonia's QA pass, 29 Nov: STAY-3535 showed
 * To be paid $1,165 and, a line lower, "about $1,165 (work-trade: $756 off…)", while its log said "full work exchange
 * for the room; food not included"). First match wins:
 *   1. Booked before (stays.booked_before): the money is in the team's sheet; no figure at all.
 *   2. The deal: a total the team set (Approve, or Set the money). It beats any estimate.
 *   3. A deal note with no total: the team agreed something in words; no estimate (it would contradict them), only
 *      the note and a nudge to set the total.
 *   4. The estimate: the place's price for these dates (incl. VAT), work-trade's part (lib/work-trade.ts: a dorm bed
 *      from 20 hours, or `offPerMonth` off a month for every `everyHours` under that), food.
 *   5. Nothing to go on.
 * Extra charges and checked payments count in Still to pay for 2 and 4 (and for 3 once there are charges).
 */
import { STAY_RULES } from '@/modules/m15-bookings/lib/pricing'
import { STAY_SETTINGS } from './config'
import { balanceDue, chargesTotal } from './deal'
import type { StayPrice } from './work-trade'

/** "Money in the team's sheet": what shows where an amount would be for a stay booked before Stays */
export const moneyElsewhere = (sheet = STAY_SETTINGS?.sheetName) => `Money in ${sheet || "the team's sheet"}`

/** "incl. 10% VAT", or '' when the community charges none */
export const inclVat = (percent = STAY_RULES.vatPercent) => (percent > 0 ? `incl. ${percent}% VAT` : '')

/** What a guest's total says about VAT, as the booking wizard says it: "incl. 10% VAT", except when the total is only
 *  food (a dorm bed on work-trade: no place is charged), or there is no VAT */
export const vatSay = (est: StayPrice | null) => (est?.workTrade?.dorm ? '' : inclVat())

export interface MoneyLine { label: string; amount: number; minus?: boolean }

export type StayMoney =
  | { kind: 'elsewhere'; label: string }
  | { kind: 'deal'; total: number; deposit: number | null; extras: number; paid: number; due: number; note: string | null }
  | { kind: 'note'; note: string; extras: number; paid: number; due: number | null }
  | { kind: 'estimate'; total: number; lines: MoneyLine[]; vat: string; extras: number; paid: number; due: number; workTrade: boolean }
  | { kind: 'none'; extras: number; paid: number; due: number | null }

interface MoneyStay { total_amount: number | string | null; deposit_amount: number | string | null; deal_note: string | null; booked_before?: boolean | null; currency: string }

export function stayMoney(
  s: MoneyStay,
  payments: { amount: number | null; checked_at: string | null }[],
  charges: { amount: number | string }[],
  est: StayPrice | null,
  fmt: (n: number) => string,
): StayMoney {
  if (s.booked_before) return { kind: 'elsewhere', label: moneyElsewhere() }
  const extras = chargesTotal(charges)
  const paid = payments.filter(p => p.checked_at).reduce((n, p) => n + Number(p.amount ?? 0), 0)
  if (s.total_amount !== null) {
    const total = Number(s.total_amount)
    return { kind: 'deal', total, deposit: s.deposit_amount === null ? null : Number(s.deposit_amount), extras, paid, due: balanceDue(total, payments, charges) ?? 0, note: s.deal_note }
  }
  const note = s.deal_note?.trim()
  if (note) return { kind: 'note', note, extras, paid, due: balanceDue(null, payments, charges) }
  if (est) {
    const lines: MoneyLine[] = [{ label: `The place, ${est.base.nights} night${est.base.nights === 1 ? '' : 's'}${est.base.discount ? ` (${est.base.discount.percent}% long-stay discount)` : ''}`, amount: est.base.total }]
    if (est.workTrade) {
      const w = est.workTrade
      lines.push(w.dorm
        ? { label: 'Their hours pay for the dorm bed', amount: est.base.total, minus: true }
        : { label: 'Their hours pay for a dorm bed', amount: est.base.total - (est.total - w.food), minus: true })
      if (w.food > 0) lines.push({ label: `Food, ${fmt(w.perDay)} a day`, amount: w.food })
    }
    // Under 20 hours: every `everyHours` a week take `offPerMonth` off a month, pro rata (lib/work-trade.ts › hoursOff)
    if (est.hoursOff) lines.push({ label: `Their ${est.hoursOff.hours} hours a week (${fmt(est.hoursOff.perMonth)} off a month)`, amount: est.hoursOff.amount, minus: true })
    return { kind: 'estimate', total: est.total, lines, vat: est.base.vat ? inclVat(est.base.vat.percent) : '', extras, paid, due: balanceDue(est.total, payments, charges) ?? 0, workTrade: !!est.workTrade || !!est.hoursOff }
  }
  return { kind: 'none', extras, paid, due: balanceDue(null, payments, charges) }
}
