import { NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { appUrl, sendStayMessage } from '@/modules/m20-stays/lib/mail'
import { toGuest, toTeam } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { logStay, openByToken } from '@/modules/m20-stays/lib/server'

/** The booker cancels (a request, or a stay before it starts): Not coming, the room let go, the team told */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { token } = await params
  const service = createServiceClient()
  const opened = await openByToken(service, token)
  if (!opened || !opened.person.is_booker) return NextResponse.json({ error: 'Only the person who booked can cancel it.' }, { status: 403 })
  const { stay, person } = opened
  if (['on_site', 'left', 'not_coming'].includes(stay.stage)) return NextResponse.json({ error: 'This stay can no longer be cancelled here.' }, { status: 409 })
  // Not coming lets its bed go (stays_free_bed): the room is cancelled, or kept for whoever shares it
  await service.from('stays').update({ stage: 'not_coming', closed_as: 'cancelled', closed_at: new Date().toISOString(), hold_until: null }).eq('id', stay.id)
  await logStay(service, stay.id, 'cancelled', { body: 'Cancelled by the guest on their private link' })
  await sendStayMessage(service, stay.id, 'team', toTeam.cancelled(person.first_name, stay, `${appUrl()}/admin/stays/${stay.id}`), 'team')
  await tellBooker(service, stay.id, link => toGuest.cancelled(stay, link))
  return NextResponse.json({ ok: true })
}
