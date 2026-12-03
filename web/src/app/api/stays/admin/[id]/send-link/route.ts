import { NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { balanceDue } from '@/modules/m20-stays/lib/deal'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import type { StayPaymentRow, StayRow } from '@/modules/m20-stays/lib/types'

/**
 * The team sends the booker their private link again, with the email that fits where the stay is: their request
 * (a stay added by hand, or a link never opened), "finish booking by …" once it's confirmed, or the balance once the
 * deposit is in. Each email carries a fresh link.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi()
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const { data } = await gate.mine.from('stays').select('*').eq('id', id).maybeSingle()
  if (!data) return NextResponse.json({ error: 'No such stay.' }, { status: 404 })
  const stay = data as StayRow
  if (['left', 'not_coming'].includes(stay.stage)) return NextResponse.json({ error: 'This stay is over.' }, { status: 409 })
  const service = createServiceClient()
  let sent = 'request'
  if (stay.stage === 'confirmed') {
    await tellBooker(service, id, link => toGuest.confirmed(stay, link)); sent = 'finish booking'
  // Fully paid too (Oscar, 3 Dec: Jimena's fully paid stay would have been sent "we got your request"): "You're coming!"
  } else if (['deposit_paid', 'fully_paid', 'arriving'].includes(stay.stage)) {
    const { data: pays } = await gate.mine.from('stay_payments').select('*').eq('stay_id', id)
    const { data: charges } = await gate.mine.from('stay_charges').select('amount').eq('stay_id', id)
    const due = balanceDue(stay.total_amount, (pays ?? []) as StayPaymentRow[], charges ?? []) ?? 0
    if (due > 0) { await tellBooker(service, id, link => toGuest.balanceDue(stay, due, stay.check_in ?? '', link)); sent = 'balance' }
    else await tellBooker(service, id, link => toGuest.coming(stay, link))
  } else {
    await tellBooker(service, id, link => (stay.nothing_free && !stay.item_id ? toGuest.waitingList(stay, link) : toGuest.requestSent(stay, link)))
  }
  return NextResponse.json({ ok: true, sent })
}
