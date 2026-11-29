import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { clientIp, withinLimits } from '@/modules/m20-stays/lib/guard'
import { appUrl, sendStayMessage } from '@/modules/m20-stays/lib/mail'
import { toGuest } from '@/modules/m20-stays/lib/messages'
import { issueLink } from '@/modules/m20-stays/lib/server'
import { stayLink } from '@/modules/m20-stays/lib/tokens'

/** A lost private link: a new one, to the email on the stay. Answers the same either way, so it reveals nothing */
export async function POST(req: NextRequest) {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { email } = await req.json().catch(() => ({})) as { email?: string }
  const e = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 200) : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return NextResponse.json({ error: "That email doesn't look right." }, { status: 400 })
  const service = createServiceClient()
  const over = await withinLimits(service, 'lost_link', clientIp(req), e)
  if (over) return NextResponse.json({ ok: true })

  // Their newest stay that is still open (or the newest of all)
  const { data: rows } = await service.from('stay_people').select('id, stay_id, created_at').eq('email', e).order('created_at', { ascending: false }).limit(10)
  if (rows?.length) {
    const { data: stays } = await service.from('stays').select('id, stage').in('id', rows.map(r => r.stay_id))
    const open = new Set((stays ?? []).filter(s => !['left', 'not_coming'].includes(s.stage)).map(s => s.id))
    const pick = rows.find(r => open.has(r.stay_id)) ?? rows[0]
    if ((stays ?? []).some(s => s.id === pick.stay_id)) {
      const token = await issueLink(service, pick.id)
      await sendStayMessage(service, pick.stay_id, [e], toGuest.lostLink(stayLink(appUrl(), token)), 'guest')
    }
  }
  return NextResponse.json({ ok: true })
}
