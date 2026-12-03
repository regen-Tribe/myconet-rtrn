import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { ensurePlaceholder, logStay } from '@/modules/m20-stays/lib/server'
import type { StayPersonRow, StayRow } from '@/modules/m20-stays/lib/types'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { toGuest } from '@/modules/m20-stays/lib/messages'

/**
 * An admin says yes (Admin › Stays › a stay): the deal, the room booked for the booker, held for Finish booking.
 * The room booking needs the booker's profile; if their private link was never opened, the admin vouches for the
 * email here and a placeholder is made. The yes itself runs as the admin (stay_confirm checks it again).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi({ admin: true })
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const body = await req.json().catch(() => ({})) as { total?: number; deposit?: number; holdDays?: number; note?: string | null; payLink?: string; balanceLink?: string }
  if (!(Number(body.total) >= 0) || !(Number(body.deposit) >= 0)) return NextResponse.json({ error: 'Set the total and the deposit.' }, { status: 400 })
  const link = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  for (const l of [link(body.payLink), link(body.balanceLink)]) {
    if (l && (!/^https:\/\/\S+$/.test(l) || l.length > 500)) return NextResponse.json({ error: 'A Wise link starts with https://' }, { status: 400 })
  }

  const service = createServiceClient()
  const { data: stay } = await gate.mine.from('stays').select('id, booker_id').eq('id', id).maybeSingle()
  if (!stay) return NextResponse.json({ error: 'No such stay.' }, { status: 404 })
  if (!stay.booker_id) {
    const { data: booker } = await service.from('stay_people').select('*').eq('stay_id', id).eq('is_booker', true).maybeSingle()
    const b = booker as StayPersonRow | null
    if (!b?.email) return NextResponse.json({ error: 'The booker has no email: add one first.' }, { status: 400 })
    try {
      const p = await ensurePlaceholder(service, { email: b.email, firstName: b.first_name, lastName: b.last_name })
      await service.from('stay_people').update({ profile_id: p.id }).eq('id', b.id)
      await service.from('stays').update({ booker_id: p.id }).eq('id', id)
      await logStay(service, id, 'changed', { by: gate.userId, body: p.created ? 'Profile made for the booker (no account yet: a placeholder profile)' : 'Booker joined to their profile', data: { profile: p.id } })
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
    }
  }

  const { data, error } = await gate.mine.rpc('stay_confirm', {
    p_stay: id, p_total: Number(body.total), p_deposit: Number(body.deposit), p_hold_days: Math.round(Number(body.holdDays) || 3), p_note: body.note ?? null,
    p_pay_link: link(body.payLink) || null, p_balance_link: link(body.balanceLink) || null,
  })
  if (error) {
    const taken = error.code === '23P01'
    return NextResponse.json({ error: taken ? 'That room is already booked on some of those nights.' : error.message }, { status: taken ? 409 : 400 })
  }
  // "Your stay is confirmed: finish booking by …"
  await tellBooker(service, id, link => toGuest.confirmed(data as StayRow, link))
  return NextResponse.json({ ok: true, stay: data })
}
