import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import type { StayRow } from '@/modules/m20-stays/lib/types'

/** An admin says no: Not coming (declined), the room let go, the reason for the team only */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi({ admin: true })
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const { reason } = await req.json().catch(() => ({})) as { reason?: string }
  const { data, error } = await gate.mine.rpc('stay_decline', { p_stay: id, p_reason: reason?.trim() || null })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  await tellBooker(createServiceClient(), id, link => toGuest.declined(data as StayRow, link))
  return NextResponse.json({ ok: true, stay: data })
}
