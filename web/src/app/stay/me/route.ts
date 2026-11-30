import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/core/lib/supabase/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { loadMyStay } from '@/modules/m20-stays/lib/my-stay'
import { issueLink } from '@/modules/m20-stays/lib/server'

export const dynamic = 'force-dynamic'

/**
 * Your stay, from the portal: a signed-in person's current or next stay opens on its private page, with a fresh link
 * (the emailed one keeps working). No stay: the booking. Only their own row on a stay they're on (RLS, my_stay).
 */
export async function GET(req: NextRequest) {
  if (!STAYS_ON) return new NextResponse('Not found', { status: 404 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/auth/login', req.url))
  const stay = await loadMyStay(supabase, user.id)
  if (!stay) return NextResponse.redirect(new URL('/book', req.url))
  const service = createServiceClient()
  let personId = stay.personId
  if (!personId) {
    // The booker, joined to the stay by booker_id before their row was linked to their profile
    const { data: booker } = await service.from('stay_people').select('id').eq('stay_id', stay.id).eq('is_booker', true).maybeSingle()
    personId = booker?.id ?? null
  }
  if (!personId) return NextResponse.redirect(new URL('/book', req.url))
  const token = await issueLink(service, personId, { handed: true })
  const res = NextResponse.redirect(new URL(`/stay/${token}`, req.url))
  res.headers.set('Referrer-Policy', 'no-referrer')
  res.headers.set('Cache-Control', 'no-store')
  return res
}
