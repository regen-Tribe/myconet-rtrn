import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { isTestStay } from '@/modules/m20-stays/admin/test-accounts'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { appUrl, sendStayMessage } from '@/modules/m20-stays/lib/mail'
import { toGuest, toTeam } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { logStay, openByToken } from '@/modules/m20-stays/lib/server'
import { balanceDue } from '@/modules/m20-stays/lib/deal'
import { money } from '@/modules/m20-stays/lib/show'

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' }

/**
 * "I paid", on the private link (the booker): which payment (the deposit, the whole stay, or the balance), and a
 * screenshot if they like (into the private stay-payments bucket: only admins and the hospitality lead see it).
 * The team is told "Lena says she paid $500: check payment". An admin's Checked decides; this only says so.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { token } = await params
  const service = createServiceClient()
  const opened = await openByToken(service, token)
  if (!opened || !opened.person.is_booker) return NextResponse.json({ error: 'Only the person who booked can do this.' }, { status: 403 })
  const { stay, person } = opened
  const form = await req.formData().catch(() => null)
  const kind = String(form?.get('kind') ?? '')
  if (!['deposit', 'full', 'balance'].includes(kind)) return NextResponse.json({ error: 'Which payment was it?' }, { status: 400 })
  // The rest: whatever the page's "Pay the rest" shows, extras (food, laundry) included, at any booked stage where some
  // is still due: Ready to arrive and On site too, and Fully paid with extras added after (the review of 9 Dec: the page
  // offered it and this refused "nothing to pay")
  const open = kind === 'balance' ? ['deposit_paid', 'fully_paid', 'arriving', 'on_site'] : ['confirmed', 'deposit_paid']
  if (!open.includes(stay.stage) || (kind !== 'balance' && stay.total_amount === null) || stay.booked_before) return NextResponse.json({ error: 'There is nothing to pay on this stay right now.' }, { status: 409 })
  if (stay.stage === 'confirmed' && !stay.agreed_at) return NextResponse.json({ error: 'Please agree to the agreements first.' }, { status: 409 })
  const { data: pays } = await service.from('stay_payments').select('amount, checked_at, claimed_at, kind').eq('stay_id', stay.id)
  const { data: charges } = await service.from('stay_charges').select('amount').eq('stay_id', stay.id)
  const rest = balanceDue(stay.total_amount === null ? null : Number(stay.total_amount), (pays ?? []).map(p => ({ amount: p.amount === null ? null : Number(p.amount), checked_at: p.checked_at })), charges ?? []) ?? 0
  if (kind === 'balance' && rest <= 0) return NextResponse.json({ error: 'There is nothing to pay on this stay right now.' }, { status: 409 })
  const amount = kind === 'deposit' ? Number(stay.deposit_amount ?? 0) : kind === 'full' ? Math.max(0, Number(stay.total_amount) - (pays ?? []).filter(p => p.checked_at).reduce((s, p) => s + Number(p.amount ?? 0), 0)) : rest
  if ((pays ?? []).some(p => p.claimed_at && !p.checked_at && p.kind === kind)) return NextResponse.json({ ok: true, already: true })

  let path: string | null = null
  const file = form?.get('screenshot')
  if (file && typeof file === 'object' && 'arrayBuffer' in file && (file as File).size > 0) {
    const f = file as File
    const ext = TYPES[f.type]
    if (!ext) return NextResponse.json({ error: 'A screenshot can be a photo (JPG, PNG, WebP, HEIC) or a PDF.' }, { status: 400 })
    if (f.size > 5 * 1024 * 1024) return NextResponse.json({ error: 'The screenshot is too big (5 MB at most).' }, { status: 400 })
    path = `${stay.id}/${crypto.randomUUID()}.${ext}`
    const { error } = await service.storage.from('stay-payments').upload(path, await f.arrayBuffer(), { contentType: f.type })
    if (error) return NextResponse.json({ error: 'Could not keep the screenshot. Try again, or send it on WhatsApp.' }, { status: 500 })
  }

  const { error } = await service.from('stay_payments').insert({ stay_id: stay.id, kind, source: 'guest', amount, currency: stay.currency, claimed_at: new Date().toISOString(), screenshot_path: path })
  if (error) return NextResponse.json({ error: 'Could not save it. Please try again.' }, { status: 500 })
  await logStay(service, stay.id, 'paid', { body: `Says they paid ${money(amount, stay.currency)} (${kind === 'full' ? 'the whole stay' : kind})${path ? ', with a screenshot' : ''}` })
  // A test account's stay: no team email, as the daily job does (the log line above still shows it)
  if (!(await isTestStay(service, stay.id))) {
    await sendStayMessage(service, stay.id, 'team', toTeam.paid(person.first_name, money(amount, stay.currency), `${appUrl()}/admin/stays/${stay.id}`), 'team')
  }
  // The guest's own note of it: "Almost booked!" until the deposit is checked; the rest of a booked stay, "You're coming!"
  await tellBooker(service, stay.id, link => (kind === 'balance' ? toGuest.restPaid(stay, amount, link) : toGuest.almostBooked(stay, amount, link)))
  return NextResponse.json({ ok: true })
}
