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
  // Once they're here the link has nothing to do: every email below would be about before (Sonia, 9 Dec: Oscar On site
  // was offered "Send the link again", and it would have sent "We got your request")
  if (stay.stage === 'on_site') return NextResponse.json({ error: "They're here already: write to them on WhatsApp." }, { status: 409 })
  // Booked and their last night has passed (the click-test of 9 Dec: a stay a week over still offered Finish booking)
  if (stay.check_out && stay.check_out <= new Date().toISOString().slice(0, 10)) return NextResponse.json({ error: 'Their dates are over: confirm their arrival or cancel the stay.' }, { status: 409 })
  const application = stay.answers?.apprentice
  // A lead added by hand from a DM never sent a request: "We got your request" would be news to them
  if (stay.stage === 'lead' && !application) return NextResponse.json({ error: "A lead hasn't asked for a stay yet: write to them on WhatsApp or by email." }, { status: 409 })
  const service = createServiceClient()
  const { data: pays } = await gate.mine.from('stay_payments').select('*').eq('stay_id', id)
  const payments = (pays ?? []) as StayPaymentRow[]
  // They tapped "I paid" and the team hasn't checked it yet: tell them that, never to pay again
  const claim = payments.find(p => p.claimed_at && !p.checked_at)
  // Someone with an account already: "it's in your Dashboard", never "choose a password" (the review of 9 Dec)
  const { data: bk } = await gate.mine.from('stay_people').select('profile_id').eq('stay_id', id).eq('is_booker', true).maybeSingle()
  const account = bk?.profile_id ? 'mine' as const : undefined
  let sent = 'request'
  if (application && !stay.check_in) {
    await tellBooker(service, id, link => toGuest.applicationSent(application, link, account)); sent = 'application'
  } else if (stay.stage === 'confirmed') {
    if (claim) { await tellBooker(service, id, link => toGuest.almostBooked(stay, claim.amount === null ? null : Number(claim.amount), link)); sent = 'almost booked' }
    else { await tellBooker(service, id, link => toGuest.confirmed(stay, link)); sent = 'finish booking' }
  // Fully paid too (Oscar, 3 Dec: Jimena's fully paid stay would have been sent "we got your request"): "You're coming!"
  } else if (['deposit_paid', 'fully_paid', 'arriving'].includes(stay.stage)) {
    const { data: charges } = await gate.mine.from('stay_charges').select('amount').eq('stay_id', id)
    // Booked before: the money is in the team's sheet, so the portal never asks for any
    const due = stay.booked_before || claim ? 0 : balanceDue(stay.total_amount, payments, charges ?? []) ?? 0
    if (due > 0) { await tellBooker(service, id, link => toGuest.balanceDue(stay, due, stay.check_in ?? '', link)); sent = 'balance' }
    else { await tellBooker(service, id, link => toGuest.coming(stay, link)); sent = 'coming' }
  } else {
    await tellBooker(service, id, link => (stay.nothing_free && !stay.item_id ? toGuest.waitingList(stay, link, account) : toGuest.requestSent(stay, link, account)))
  }
  return NextResponse.json({ ok: true, sent })
}
