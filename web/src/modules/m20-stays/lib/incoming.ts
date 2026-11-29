/**
 * What Wise says came in (step 7), server only: the payments reader (payments-reader/wise-reader.gs) posts each
 * "you received" email's facts; this keeps each email once, finds the stay by its reference (STAY-4821) or, without
 * one, by the guest's full name in the reference (findByName), and records
 * the money on it. Nothing here marks a payment checked: an admin's Checked decides. An email with no stay waits as
 * "money with no stay found" until an admin matches it (matchIncoming) or sets it aside.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { appUrl, sendStayMessage } from './mail'
import { toTeam } from './messages'
import { logStay } from './server'
import { money, partyName } from './show'
import type { StayPaymentRow, StayPersonRow, StayRow } from './types'

export interface IncomingFacts {
  messageId: string
  receivedAt: string | null
  amount: number | null
  currency: string | null
  sender: string | null
  reference: string | null
  subject: string | null
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** One email's facts as the reader sends them, cleaned; null when there's no message id to keep it by */
export function parseIncoming(raw: unknown): IncomingFacts | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const messageId = str(o.messageId, 200)
  if (!messageId) return null
  const amount = typeof o.amount === 'number' ? o.amount : typeof o.amount === 'string' ? Number(o.amount.replace(/[^\d.]/g, '')) : NaN
  const currency = str(o.currency, 10)?.toUpperCase() ?? null
  const at = str(o.receivedAt, 40)
  return {
    messageId,
    receivedAt: at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : null,
    amount: Number.isFinite(amount) && amount >= 0 && amount < 1e10 ? Math.round(amount * 100) / 100 : null,
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    sender: str(o.sender, 200),
    reference: str(o.reference, 200),
    subject: str(o.subject, 300),
  }
}

/** The stay's reference in what the payer wrote, or in the subject: STAY-4821, stay 4821, STAY4821 */
export function findRef(prefix: string, ...texts: (string | null)[]): string | null {
  const re = new RegExp(`\\b${prefix.replace(/[^A-Za-z0-9]/g, '')}[\\s_-]?(\\d{4,6})\\b`, 'i')
  for (const t of texts) {
    const m = t?.match(re)
    if (m) return `${prefix.toUpperCase()}-${m[1]}`
  }
  return null
}

/** Words of a name or a reference, lower case, without accents: "María O'Neil" → maria, oneil (initials dropped) */
export function nameWords(t: string | null | undefined): string[] {
  return (t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '')
    .split(/[^a-z0-9]+/).filter(w => w.length > 1)
}

/** The person's name is in the text: a word of their first name and a word of their last name (no last name: never) */
export function nameIn(p: { first_name: string; last_name: string | null }, text: string | null): boolean {
  const have = new Set(nameWords(text))
  return nameWords(p.first_name).some(w => have.has(w)) && nameWords(p.last_name).some(w => have.has(w))
}

/** Stays that can still receive money: confirmed and not fully paid yet */
const WAITING: StayRow['stage'][] = ['confirmed', 'deposit_paid', 'arriving', 'on_site']

/**
 * No reference (Sonia, 29 Nov: "let's make it accessible"; guests write their full name in Wise's reference): the
 * stay waiting for money with a guest of that name. The name they wrote counts first, the sender's only when it
 * names nobody. Several stays fit: the amount decides (deposit, whole stay or the rest). Still unclear, or none:
 * null, and the team matches it by hand.
 */
async function findByName(service: SupabaseClient, f: IncomingFacts): Promise<StayRow | null> {
  if (!f.reference && !f.sender) return null
  const { data: stays } = await service.from('stays').select('*').in('stage', WAITING)
  if (!stays?.length) return null
  const { data: people } = await service.from('stay_people').select('stay_id, first_name, last_name')
    .in('stay_id', stays.map(s => s.id)).eq('is_child', false)
  const fits = (text: string | null) => (stays as StayRow[]).filter(s => (people ?? []).some(p => p.stay_id === s.id && nameIn(p, text)))
  let found = fits(f.reference)
  if (!found.length) found = fits(f.sender)
  if (found.length === 1) return found[0]
  if (found.length > 1 && f.amount !== null) {
    const owed = (s: StayRow) => {
      const total = s.total_amount === null ? null : Number(s.total_amount)
      const deposit = s.deposit_amount === null ? null : Number(s.deposit_amount)
      return [total, deposit, total !== null && deposit !== null ? total - deposit : null]
    }
    const byAmount = found.filter(s => owed(s).some(a => a !== null && Math.abs(a - f.amount!) < 1))
    if (byAmount.length === 1) return byAmount[0]
  }
  return null
}

/**
 * Records the money on the stay: a guest's "I paid" that Wise hasn't confirmed yet gets what Wise saw; otherwise a
 * new payment with source "wise-email". Never checked. Returns the payment's id.
 */
async function recordOnStay(service: SupabaseClient, f: IncomingFacts, stay: StayRow, by: string | null, byName = false): Promise<string | null> {
  const seen = { amount: f.amount, currency: f.currency, sender: f.sender, reference: f.reference, received_at: f.receivedAt, message_id: f.messageId }
  const { data: pays } = await service.from('stay_payments').select('*').eq('stay_id', stay.id).order('created_at')
  const list = (pays ?? []) as StayPaymentRow[]
  // A guest's "I paid" for about this amount, not yet seen in Wise
  const claim = list.find(p => p.claimed_at && !p.checked_at && !p.wise_seen && (f.amount === null || p.amount === null || Math.abs(Number(p.amount) - f.amount) < 1))
  let paymentId: string | null = null
  if (claim) {
    await service.from('stay_payments').update({ wise_seen: seen, wise_seen_at: new Date().toISOString() }).eq('id', claim.id)
    paymentId = claim.id
  } else {
    const checked = list.filter(p => p.checked_at).reduce((n, p) => n + Number(p.amount ?? 0), 0)
    const kind = checked > 0 ? 'balance' : stay.total_amount !== null && f.amount !== null && f.amount >= Number(stay.total_amount) ? 'full' : 'deposit'
    const { data } = await service.from('stay_payments').insert({
      stay_id: stay.id, kind, source: 'wise-email', amount: f.amount, currency: f.currency ?? stay.currency,
      wise_seen: seen, wise_seen_at: new Date().toISOString(),
    }).select('id').single()
    paymentId = data?.id ?? null
  }
  await logStay(service, stay.id, 'wise', {
    by, body: `Wise received ${money(f.amount, f.currency ?? stay.currency)}${f.sender ? ` from ${f.sender}` : ''}${by ? ' (matched by hand)' : byName ? ' (matched by name, no reference)' : ''}`,
    data: { message_id: f.messageId, payment: paymentId },
  })
  const { data: people } = await service.from('stay_people').select('*').eq('stay_id', stay.id).order('sort_order')
  await sendStayMessage(service, stay.id, 'team',
    toTeam.wiseReceived(partyName((people ?? []) as StayPersonRow[]), money(f.amount, f.currency ?? stay.currency), stay.ref, `${appUrl()}/admin/stays/${stay.id}`, byName), 'team')
  return paymentId
}

export type IncomingResult = 'matched' | 'unmatched' | 'duplicate' | 'error'

/** One email from the reader: kept once, matched by the stay's reference, or else by the guest's name (findByName) */
export async function takeIncoming(service: SupabaseClient, f: IncomingFacts, prefix: string): Promise<IncomingResult> {
  const { data: row, error } = await service.from('stay_incoming_payments').insert({
    message_id: f.messageId, received_at: f.receivedAt, amount: f.amount, currency: f.currency, sender: f.sender, reference: f.reference, subject: f.subject,
  }).select('id').single()
  if (error) return error.code === '23505' ? 'duplicate' : 'error'
  const ref = findRef(prefix, f.reference, f.subject)
  const byRef = ref ? (await service.from('stays').select('*').eq('ref', ref).maybeSingle()).data as StayRow | null : null
  const stay = byRef ?? await findByName(service, f)
  if (!stay) return 'unmatched'
  const paymentId = await recordOnStay(service, f, stay, null, !byRef)
  await service.from('stay_incoming_payments').update({ stay_id: stay.id, payment_id: paymentId }).eq('id', row.id)
  return 'matched'
}

/** An admin matches money with no stay found to a stay (by its reference) */
export async function matchIncoming(service: SupabaseClient, incomingId: string, ref: string, adminId: string): Promise<string | null> {
  const { data: row } = await service.from('stay_incoming_payments').select('*').eq('id', incomingId).maybeSingle()
  if (!row) return 'No such payment.'
  if (row.stay_id) return 'It is matched already.'
  const { data: stay } = await service.from('stays').select('*').eq('ref', ref.trim().toUpperCase()).maybeSingle()
  if (!stay) return `No stay has the reference ${ref.trim().toUpperCase()}.`
  const f: IncomingFacts = { messageId: row.message_id, receivedAt: row.received_at, amount: row.amount === null ? null : Number(row.amount), currency: row.currency, sender: row.sender, reference: row.reference, subject: row.subject }
  const paymentId = await recordOnStay(service, f, stay as StayRow, adminId)
  await service.from('stay_incoming_payments').update({ stay_id: stay.id, payment_id: paymentId, matched_by: adminId, set_aside_at: null, set_aside_by: null }).eq('id', incomingId)
  return null
}
