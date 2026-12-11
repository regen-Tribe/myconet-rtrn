import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { logStay } from '@/modules/m20-stays/lib/server'
import type { StayRow } from '@/modules/m20-stays/lib/types'

/**
 * The team cancelled a stay on its page and chose to email the guest (Sonia, 11 Dec: "all of them"). Only for a stay
 * that is cancelled (Not coming, not declined: Decline sends its own email), and once: a second call sends nothing
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi()
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const { data: stay } = await gate.mine.from('stays').select('*').eq('id', id).maybeSingle()
  if (!stay) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (stay.stage !== 'not_coming' || stay.closed_as === 'declined') return NextResponse.json({ error: 'This stay isn’t cancelled.' }, { status: 409 })
  const service = createServiceClient()
  const { count } = await service.from('stay_events').select('id', { count: 'exact', head: true }).eq('stay_id', id).eq('data->>job', 'told_cancelled')
  if (count) return NextResponse.json({ ok: true, already: true })
  await logStay(service, id, 'changed', { body: 'The guest was emailed that the stay is cancelled', data: { job: 'told_cancelled' } })
  await tellBooker(service, id, link => toGuest.cancelledByTeam(stay as StayRow, link))
  return NextResponse.json({ ok: true })
}
