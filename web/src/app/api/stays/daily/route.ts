import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { balanceDue } from '@/modules/m20-stays/lib/deal'
import { appUrl, sendStayMessage } from '@/modules/m20-stays/lib/mail'
import { toGuest, toTeamDaily } from '@/modules/m20-stays/lib/messages'
import { tellBooker } from '@/modules/m20-stays/lib/notify'
import { logStay } from '@/modules/m20-stays/lib/server'
import { EARLY } from '@/modules/m20-stays/lib/stages'
import { addDays, partyName, todayKey } from '@/modules/m20-stays/lib/show'
import type { StayPaymentRow, StayPersonRow, StayRow } from '@/modules/m20-stays/lib/types'

/**
 * Stays' daily jobs, once a morning (the Worker has no timer: something outside calls this, POST with the
 * x-stays-key header = the STAYS_DAILY_SECRET secret; what calls it is decided at go-live: a GitHub Actions schedule
 * or a Google script). Safe to call twice: each reminder is sent once per stay (the log says so).
 *   1. Holds: a day before a confirmed stay's hold ends, remind the guest; once it has ended with no "I paid", let
 *      the room go (the booking is cancelled, the stay goes back to Talking) and tell the team.
 *   2. The balance: 14 days before arrival, remind a guest whose deposit is checked of what's still to pay.
 *   3. Stages that follow the calendar: paid stays arriving within 2 days become Arriving; stays on site whose
 *      departure has passed become Left. (On site stays the team's tap: the welcome.)
 *   4. Forget what is due (stays_forget_due).
 *   5. The morning summary to admins and the hospitality lead, only when something waits.
 * Not here yet: the 48-hour form (step 8). The Wise email reader posts to /api/stays/payments/incoming on its own.
 * A Worker may make about 50 outside calls per request, so each job does a few stays per run.
 */
const PER_JOB = 6

export async function POST(req: NextRequest) {
  const secret = process.env.STAYS_DAILY_SECRET
  if (!STAYS_ON || !secret || req.headers.get('x-stays-key') !== secret) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const service = createServiceClient()
  const today = todayKey()
  const now = new Date()
  const done: Record<string, number> = {}
  const count = (k: string) => { done[k] = (done[k] ?? 0) + 1 }

  // Which reminders a stay has had (the log keeps them as email lines with data.job)
  const sent = async (stayId: string, job: string) => {
    const { count: n } = await service.from('stay_events').select('id', { count: 'exact', head: true }).eq('stay_id', stayId).eq('data->>job', job)
    return (n ?? 0) > 0
  }
  const mark = (stayId: string, job: string) => logStay(service, stayId, 'changed', { body: `Daily: ${job.replace('_', ' ')}`, data: { job } })
  const peopleOf = async (stayId: string) => ((await service.from('stay_people').select('*').eq('stay_id', stayId).order('sort_order')).data ?? []) as StayPersonRow[]

  // 1. Holds
  const { data: held } = await service.from('stays').select('*').eq('stage', 'confirmed').not('hold_until', 'is', null).order('hold_until').limit(40)
  for (const s of (held ?? []) as StayRow[]) {
    const ends = new Date(s.hold_until!)
    if (ends > now && ends.getTime() - now.getTime() < 26 * 3600e3 && (done.hold_reminder ?? 0) < PER_JOB && !(await sent(s.id, 'hold_reminder'))) {
      await tellBooker(service, s.id, link => toGuest.holdReminder(s, link), { wait: true })
      await mark(s.id, 'hold_reminder'); count('hold_reminder')
    }
    if (ends <= now && (done.hold_ended ?? 0) < PER_JOB) {
      const { data: claims } = await service.from('stay_payments').select('id').eq('stay_id', s.id).not('claimed_at', 'is', null).limit(1)
      if (claims?.length) continue // they say they paid: the team checks first
      // The stay lets go of its bed first, so the bed's cancel doesn't log "no bed" on it
      await service.from('stays').update({ stage: 'talking', hold_until: null, booking_id: null }).eq('id', s.id)
      // A room another open stay shares stays booked for them
      const { count: sharing } = s.booking_id
        ? await service.from('stays').select('id', { count: 'exact', head: true }).eq('booking_id', s.booking_id).not('stage', 'in', '(left,not_coming)')
        : { count: 0 }
      if (s.booking_id && !sharing) await service.from('bookings').update({ status: 'cancelled' }).eq('id', s.booking_id).in('status', ['pending', 'confirmed'])
      await logStay(service, s.id, 'changed', { body: 'The hold ran out without a payment: the room is available again', data: { job: 'hold_ended' } })
      await sendStayMessage(service, s.id, 'team', toTeamDaily.holdEnded(partyName(await peopleOf(s.id)), `${appUrl()}/admin/stays/${s.id}`), 'team', { wait: true })
      count('hold_ended')
    }
  }

  // 2. The balance, 14 days before arrival
  const { data: owing } = await service.from('stays').select('*').eq('stage', 'deposit_paid').gte('check_in', today).lte('check_in', addDays(today, 14)).limit(30)
  for (const s of (owing ?? []) as StayRow[]) {
    if ((done.balance_due ?? 0) >= PER_JOB) break
    const { data: pays } = await service.from('stay_payments').select('*').eq('stay_id', s.id)
    const due = balanceDue(s.total_amount, (pays ?? []) as StayPaymentRow[]) ?? 0
    const claimed = ((pays ?? []) as StayPaymentRow[]).some(p => p.kind === 'balance' && p.claimed_at && !p.checked_at)
    if (due <= 0 || claimed || await sent(s.id, 'balance_due')) continue
    await tellBooker(service, s.id, link => toGuest.balanceDue(s, due, s.check_in!, link), { wait: true })
    await mark(s.id, 'balance_due'); count('balance_due')
  }

  // 3. Stages that follow the calendar
  const { data: arriving } = await service.from('stays').select('id').in('stage', ['deposit_paid', 'fully_paid']).lte('check_in', addDays(today, 2)).gte('check_out', today).limit(20)
  for (const s of arriving ?? []) { await service.from('stays').update({ stage: 'arriving' }).eq('id', s.id); count('arriving') }
  const { data: gone } = await service.from('stays').select('id').eq('stage', 'on_site').lt('check_out', today).limit(20)
  for (const s of gone ?? []) { await service.from('stays').update({ stage: 'left' }).eq('id', s.id); count('left') }

  // 4. Forget what is due
  const { data: forgot } = await service.rpc('stays_forget_due')

  // 5. The morning summary, only when something waits
  const [{ count: newOnes }, { data: toCheck }, { count: arrivals }, { count: stepsDue }, { count: noStay }] = await Promise.all([
    service.from('stays').select('id', { count: 'exact', head: true }).eq('stage', 'new'),
    service.from('stay_payments').select('id').not('claimed_at', 'is', null).is('checked_at', null).limit(50),
    service.from('stays').select('id', { count: 'exact', head: true }).in('stage', ['deposit_paid', 'fully_paid', 'arriving']).gte('check_in', today).lte('check_in', addDays(today, 2)),
    service.from('stay_staff').select('stay_id', { count: 'exact', head: true }).lte('next_step_on', today).not('next_step', 'is', null),
    service.from('stay_incoming_payments').select('id', { count: 'exact', head: true }).is('stay_id', null).is('set_aside_at', null),
  ])
  const lines = [
    // The statuses' words (Miro's list): Applied, Ready to arrive
    newOnes ? `${newOnes} applied` : '', toCheck?.length ? `${toCheck.length} payments to check` : '', noStay ? `${noStay} money with no stay found` : '',
    arrivals ? `${arrivals} ready to arrive` : '', stepsDue ? `${stepsDue} next steps due` : '',
  ].filter(Boolean)
  if (lines.length) {
    // The summary has no stay of its own: it's logged on the oldest new request, or the first stay with something waiting
    const { data: anchor } = await service.from('stays').select('id').in('stage', [...EARLY, 'confirmed', 'deposit_paid', 'fully_paid', 'arriving']).order('created_at').limit(1)
    if (anchor?.[0]) await sendStayMessage(service, anchor[0].id, 'team', toTeamDaily.morning(lines, `${appUrl()}/admin/people`), 'team', { keepStayPeople: true, wait: true })
    count('summary')
  }

  return NextResponse.json({ ok: true, done, forgot })
}
