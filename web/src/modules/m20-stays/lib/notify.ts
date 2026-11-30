/**
 * Telling the booker something, with a fresh private link of their own in the email. After the response, unless
 * `wait` (see `afterResponse`). Server only; never throws
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterResponse, appUrl, sendStayMessage } from './mail'
import type { StayEmail } from './messages'
import { issueLink, logStay } from './server'
import { stayLink } from './tokens'

export async function tellBooker(service: SupabaseClient, stayId: string, build: (link: string) => StayEmail, opts: { wait?: boolean } = {}) {
  if (!opts.wait) { afterResponse(service, stayId, () => tellBooker(service, stayId, build, { wait: true })); return }
  try {
    const { data: b } = await service.from('stay_people').select('id, email').eq('stay_id', stayId).eq('is_booker', true).maybeSingle()
    if (!b?.email) { await logStay(service, stayId, 'email_not_sent', { body: 'The booker has no email' }); return }
    const token = await issueLink(service, b.id)
    await sendStayMessage(service, stayId, [b.email], build(stayLink(appUrl(), token)), 'guest', { wait: true })
  } catch (e) {
    await logStay(service, stayId, 'email_not_sent', { body: e instanceof Error ? e.message : String(e) })
  }
}
