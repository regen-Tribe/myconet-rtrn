import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { showInMembers } from '@/modules/m20-stays/lib/account'
import { isPayMethod, type StayRow } from '@/modules/m20-stays/lib/types'

/**
 * An admin marks a payment checked (or records one received and checks it, saying how it was paid: Wise, cash, card,
 * bank transfer or other; Sonia, 8 Dec). The database checks it's an admin and
 * moves the stay to Deposit paid or Fully paid, making members of those with an account; they then appear in Members
 * (showInMembers). The first time the stay is paid for, the guest gets "You're coming!".
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi({ admin: true })
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const b = await req.json().catch(() => ({})) as { payment?: string; record?: number; method?: unknown }
  const { data: before } = await gate.mine.from('stays').select('stage, currency').eq('id', id).maybeSingle()
  if (!before) return NextResponse.json({ error: 'No such stay.' }, { status: 404 })

  let payment = b.payment
  if (!payment && Number(b.record) > 0) {
    if (!isPayMethod(b.method)) return NextResponse.json({ error: 'How was it paid? Choose Wise, Cash, Card, Bank transfer or Other.' }, { status: 400 })
    const { data: paid } = await gate.mine.from('stay_payments').select('id').eq('stay_id', id).not('checked_at', 'is', null).limit(1)
    const r = await gate.mine.from('stay_payments').insert({ stay_id: id, kind: paid?.length ? 'balance' : 'deposit', source: 'manual', method: b.method, amount: Number(b.record), currency: before.currency }).select('id').single()
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 400 })
    payment = r.data.id
  }
  if (!payment) return NextResponse.json({ error: 'Which payment?' }, { status: 400 })
  const { data, error } = await gate.mine.rpc('stay_payment_check', { p_payment: payment })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  const after = data as StayRow
  if (['deposit_paid', 'fully_paid', 'arriving', 'on_site'].includes(after.stage)) await showInMembers(createServiceClient(), id)
  if (before.stage === 'confirmed' && ['deposit_paid', 'fully_paid'].includes(after.stage)) {
    await tellBooker(createServiceClient(), id, link => toGuest.coming(after, link))
  }
  return NextResponse.json({ ok: true, stay: after })
}
