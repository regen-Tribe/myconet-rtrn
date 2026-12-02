import { NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { staysTeamApi } from '@/modules/m20-stays/admin/api-auth'
import { appUrl } from '@/modules/m20-stays/lib/mail'
import { issueLink, logStay } from '@/modules/m20-stays/lib/server'
import { stayLink } from '@/modules/m20-stays/lib/tokens'

/**
 * A fresh private link for the booker, for the team to hand over themselves (Sonia's QA pass, 29 Nov: when email
 * fails, the team sends it on WhatsApp). Each call makes a new link (older ones keep working, as with emails). The log
 * says who made one and when, never the link itself: the link opens the stay, so it lives only in this answer.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await staysTeamApi()
  if (gate instanceof NextResponse) return gate
  const { id } = await params
  // Through the caller's own rules first: the team may read this stay
  const { data: booker } = await gate.mine.from('stay_people').select('id, is_child').eq('stay_id', id).eq('is_booker', true).maybeSingle()
  if (!booker) return NextResponse.json({ error: 'This stay has no booker yet.' }, { status: 404 })
  try {
    const service = createServiceClient()
    const token = await issueLink(service, booker.id, { handed: true })
    await logStay(service, id, 'link_sent', { by: gate.userId, body: 'Private link copied, to send by hand', data: { person: booker.id, by_hand: true } })
    return NextResponse.json({ ok: true, link: stayLink(appUrl(), token) }, { headers: { 'cache-control': 'no-store' } })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}
