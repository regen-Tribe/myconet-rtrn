import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { clientIp, withinLimits } from '@/modules/m20-stays/lib/guard'
import { appUrl, sendStayMessage, type SendOutcome } from '@/modules/m20-stays/lib/mail'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { issueLink } from '@/modules/m20-stays/lib/server'
import { stayLink } from '@/modules/m20-stays/lib/tokens'

/**
 * A lost private link: a new one, to the email on the stay. Answers the same whether or not we know the email, so it
 * reveals nothing; over the limits (asked too often) it says so, `limited`, and sends nothing (QA, 29 Nov: "Sent again"
 * while nothing went out). With the stay's reference too (the booking's done screen), it says whether the email went
 * out: `sent`
 */
export async function POST(req: NextRequest) {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { email, ref } = await req.json().catch(() => ({})) as { email?: string; ref?: string }
  const e = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 200) : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return NextResponse.json({ error: "That email doesn't look right." }, { status: 400 })
  const service = createServiceClient()
  const over = await withinLimits(service, 'lost_link', clientIp(req), e)
  if (over) return NextResponse.json({ ok: true, limited: true })

  // Their newest stay that is still open (or the newest of all); with the reference, that stay
  const { data: rows } = await service.from('stay_people').select('id, stay_id, created_at').eq('email', e).order('created_at', { ascending: false }).limit(10)
  let outcome: SendOutcome | null = null
  let theirs = false
  if (rows?.length) {
    const { data: stays } = await service.from('stays').select('id, stage, ref').in('id', rows.map(r => r.stay_id))
    const open = new Set((stays ?? []).filter(s => !['left', 'not_coming'].includes(s.stage)).map(s => s.id))
    const named = typeof ref === 'string' && ref ? (stays ?? []).find(s => s.ref === ref) : undefined
    const pick = (named && rows.find(r => r.stay_id === named.id)) ?? rows.find(r => open.has(r.stay_id)) ?? rows[0]
    theirs = !!named
    if ((stays ?? []).some(s => s.id === pick.stay_id)) {
      const token = await issueLink(service, pick.id)
      // Waited for (one email), so the done screen can say whether it went out (QA, 29 Nov: "Sent again" while the
      // log said "email not sent")
      outcome = await sendStayMessage(service, pick.stay_id, [e], toGuest.lostLink(stayLink(appUrl(), token)), 'guest', { wait: true })
    }
  }
  // Only the person who has both the email and the stay's reference (the done screen) learns whether it went out:
  // without them the answer stays the same whether or not we know the email
  return NextResponse.json(theirs ? { ok: true, sent: outcome === 'sent' } : { ok: true })
}
