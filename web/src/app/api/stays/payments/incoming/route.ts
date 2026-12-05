import { sameSecret } from '@/core/lib/secret'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { parseIncoming, takeIncoming, type IncomingResult } from '@/modules/m20-stays/lib/incoming'

/**
 * Wise's "you received" emails, from the payments reader (web/src/modules/m20-stays/payments-reader/wise-reader.gs,
 * a Google script in a payments-only Gmail account). POST with the header x-stays-key = the STAYS_PAYMENTS_SECRET
 * secret and { "payments": [{ messageId, receivedAt, amount, currency, sender, reference, subject }] } (25 at most).
 * Each email is kept once (by messageId: sending it again is harmless) and matched by the stay's reference; nothing
 * is marked checked. The answer says what happened to each, so the reader labels only those it can let go.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.STAYS_PAYMENTS_SECRET
  if (!STAYS_ON || !secret || !sameSecret(req.headers.get('x-stays-key'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const body = await req.json().catch(() => null) as { payments?: unknown[] } | null
  if (!body || !Array.isArray(body.payments) || body.payments.length > 25) {
    return NextResponse.json({ error: 'Send { "payments": [...] }, 25 at most.' }, { status: 400 })
  }
  const service = createServiceClient()
  const { data: settings } = await service.from('stay_settings').select('ref_prefix').maybeSingle()
  const prefix = settings?.ref_prefix ?? 'STAY'
  const results: { messageId: string | null; result: IncomingResult | 'invalid' }[] = []
  for (const raw of body.payments) {
    const f = parseIncoming(raw)
    if (!f) { results.push({ messageId: null, result: 'invalid' }); continue }
    try {
      results.push({ messageId: f.messageId, result: await takeIncoming(service, f, prefix) })
    } catch (e) {
      console.error('stays incoming', e)
      results.push({ messageId: f.messageId, result: 'error' })
    }
  }
  return NextResponse.json({ ok: true, results })
}
