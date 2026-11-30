import { NextResponse } from 'next/server'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { loadStay } from '@/modules/m20-stays/admin/admin-server'

/**
 * One stay as its page shows it, read again after an action on the page (Save, Confirm, a payment checked), so the
 * page shows the new state without a reload and keeps what's typed in its forms (a live test).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi()
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'No such stay.' }, { status: 404 })
  const d = await loadStay(gate.mine, id)
  if (!d) return NextResponse.json({ error: 'No such stay.' }, { status: 404 })
  return NextResponse.json(d, { headers: { 'cache-control': 'no-store' } })
}
