import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { matchIncoming } from '@/modules/m20-stays/lib/incoming'

/** Money with no stay found: an admin matches it to a stay by its reference (setting it aside is a plain update) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi({ admin: true })
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  const { ref } = await req.json().catch(() => ({})) as { ref?: string }
  if (typeof ref !== 'string' || !ref.trim()) return NextResponse.json({ error: "Type the stay's reference, as it shows on the stay's page." }, { status: 400 })
  const problem = await matchIncoming(createServiceClient(), id, ref, gate.userId)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  return NextResponse.json({ ok: true })
}
