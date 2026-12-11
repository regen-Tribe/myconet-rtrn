import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { askedOf } from '@/modules/m20-stays/lib/asked-dates'
import { askedPriceChange } from '@/modules/m20-stays/lib/asked-dates-server'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { logStay } from '@/modules/m20-stays/lib/server'
import { dates, money } from '@/modules/m20-stays/lib/show'
import type { StayRow } from '@/modules/m20-stays/lib/types'

/**
 * An admin answers the other dates a guest asked for (Change your dates on their private link):
 * - approve: the stay takes them and its room booking moves with it (stay_change_dates, which also clears the ask);
 *   a bed booked by someone else on those nights refuses it. With `addToTotal` (ticked by default), the price-list
 *   difference for the whole stay goes onto the total, so the guest sees Pay the rest (less: the total goes down,
 *   never below 0; refunds are settled by hand). The guest gets an email with the new dates.
 * - decline: the stay keeps its dates; the guest gets an email, with the admin's line if they wrote one.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi({ admin: true })
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const b = await req.json().catch(() => ({})) as { answer?: string; addToTotal?: boolean; line?: string }
  const { data: row } = await gate.mine.from('stays').select('*').eq('id', id).maybeSingle()
  if (!row) return NextResponse.json({ error: 'No such stay.' }, { status: 404 })
  const stay = row as StayRow
  const asked = askedOf(stay)
  if (!asked) return NextResponse.json({ error: 'Nothing is asked now: it was answered or withdrawn.' }, { status: 409 })
  const service = createServiceClient()

  if (b.answer === 'decline') {
    const line = typeof b.line === 'string' ? b.line.trim().slice(0, 500) || null : null
    const { error } = await gate.mine.from('stays').update({ asked_check_in: null, asked_check_out: null, asked_at: null, asked_note: null }).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    await logStay(gate.mine, id, 'dates_answered', { by: gate.userId, body: `Declined ${dates(asked.checkIn, asked.checkOut)}${line ? `: “${line}”` : ''}` })
    await tellBooker(service, id, link => toGuest.datesDeclined({ check_in: asked.checkIn, check_out: asked.checkOut }, line, link))
    return NextResponse.json({ ok: true })
  }
  if (b.answer !== 'approve') return NextResponse.json({ error: 'Approve or decline.' }, { status: 400 })

  // Priced on the dates before the change
  const change = await askedPriceChange(service, stay, asked)
  const { error } = await gate.mine.rpc('stay_change_dates', { p_stay: id, p_check_in: asked.checkIn, p_check_out: asked.checkOut })
  if (error) {
    const taken = error.code === '23P01'
    return NextResponse.json({ error: taken ? 'Their bed is booked by someone else on some of those nights. Move them to another bed first, or decline.' : error.message }, { status: taken ? 409 : 400 })
  }

  let more: string | null = null
  const total = stay.total_amount === null ? null : Number(stay.total_amount)
  if (b.addToTotal !== false && change && total !== null && !stay.booked_before) {
    const next = Math.max(0, total + change)
    const { error: moneyError } = await gate.mine.from('stays').update({ total_amount: next }).eq('id', id)
    if (!moneyError) {
      await logStay(gate.mine, id, 'deal', { by: gate.userId, body: `Money set: total ${money(next, stay.currency)} (was ${money(total, stay.currency)}), for the new dates`, data: { total: next, was: total, deposit: stay.deposit_amount } })
      more = change > 0
        ? `Your total is now ${money(next, stay.currency)}: you can pay the rest from your stay's page.`
        : `Your total is now ${money(next, stay.currency)}, ${money(-change, stay.currency)} less. We'll settle anything you paid over it with you.`
    }
  }
  await logStay(gate.mine, id, 'dates_answered', { by: gate.userId, body: `Approved ${dates(asked.checkIn, asked.checkOut)}` })
  await tellBooker(service, id, link => toGuest.datesApproved({ check_in: asked.checkIn, check_out: asked.checkOut }, more, link))
  return NextResponse.json({ ok: true })
}
