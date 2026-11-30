/**
 * Sending a stay's messages, server only, with the meeting notes' SMTP code but settings of its own: instance config
 * stays.email (from, smtpHost, smtpPort → STAYS_EMAIL_FROM, STAYS_SMTP_HOST, STAYS_SMTP_PORT) and the
 * STAYS_SMTP_PASSWORD secret (a Gmail app password), so turning stays' email on never turns on meeting-notes email.
 * From the community's own address, so replies reach its inbox. When no secret is set, or sending fails, nothing
 * breaks: the message (subject and recipient count, never the link) goes into the stay's log as "email not sent".
 */
import { after } from 'next/server'
import { realEmail } from './show'
import type { SupabaseClient } from '@supabase/supabase-js'
import { smtpSendAll } from '@/modules/m18-meetings/lib/smtp'
import { loadStayFacts } from './email-facts'
import { renderEmail } from './email-layout'
import { PORTAL, type StayEmail, type StayMessage } from './messages'
import { logStay } from './server'

export const mailOn = () => Boolean(process.env.STAYS_EMAIL_FROM && process.env.STAYS_SMTP_HOST && process.env.STAYS_SMTP_PASSWORD)

/**
 * Runs a stay's emails after the response, so nobody waits on SMTP (28 Nov: "Send" on I paid and "Checked" on the
 * stay's page took 6–8 s). Under OpenNext `after()` is the Worker's waitUntil, which keeps it running for up to 30 s
 * after the response. Anything that throws goes into the stay's log as "email not sent". Outside a request (a
 * script) it runs at once.
 */
export function afterResponse(service: SupabaseClient, stayId: string, task: () => Promise<unknown>) {
  const run = () => task().catch(e =>
    logStay(service, stayId, 'email_not_sent', { body: (e instanceof Error ? e.message : String(e)).slice(0, 200) }).catch(() => {}))
  try { after(run) } catch { void run() }
}

/**
 * Sends one message to each address (nobody sees the others) and logs it on the stay. `'team'`: the admins and the
 * hospitality lead(s), looked up then. A message written from the stay's facts (the summary card, the subject's
 * place and reference) reads them here, once. **After the response** (`afterResponse`), unless `wait`: the daily
 * job (nobody waits on it), and the one email a guest's screen reports on ("We sent a link", "Sent again": QA, 29 Nov,
 * they said sent while the log said "email not sent"). Says what happened: 'sent', 'failed' (or no email sender),
 * 'nobody' to send to, or 'later' (after the response). A guest it reached gets `link_sent_at`. Never throws
 */
export type SendOutcome = 'sent' | 'failed' | 'nobody' | 'later'
export async function sendStayMessage(service: SupabaseClient, stayId: string, to: string[] | 'team', email: StayEmail, who: 'guest' | 'team',
  opts: { keepStayPeople?: boolean; wait?: boolean } = {}): Promise<SendOutcome> {
  if (!opts.wait) { afterResponse(service, stayId, () => sendStayMessage(service, stayId, to, email, who, { ...opts, wait: true })); return 'later' }
  try { return await sendNow(service, stayId, to, email, who, opts) } catch (e) {
    await logStay(service, stayId, 'email_not_sent', { body: (e instanceof Error ? e.message : String(e)).slice(0, 200), data: { to: who } })
    return 'failed'
  }
}

async function sendNow(service: SupabaseClient, stayId: string, to: string[] | 'team', email: StayEmail, who: 'guest' | 'team',
  opts: { keepStayPeople?: boolean }): Promise<SendOutcome> {
  const recipients = to === 'team' ? await teamEmails(service) : to
  // Stand-in addresses (people from the old sheets, ghost profiles) can't receive mail: they're left out
  let list = [...new Set(recipients.map(t => realEmail(t)?.toLowerCase() ?? '').filter(Boolean))]
  // A team email never goes to someone on that stay, even when they're on the team (Sonia booked as a guest and got
  // "New stay request: Sonia…"): they get only the guest's emails. The morning summary isn't about one stay: it keeps all
  if (who === 'team' && !opts.keepStayPeople) {
    try {
      const onStay = await stayPeopleEmails(service, stayId)
      list = list.filter(e => !onStay.has(e))
    } catch { /* can't tell who's on the stay: send to nobody rather than to the guest */ list = [] }
  }
  if (!list.length) return 'nobody'
  const msg = typeof email === 'function' ? email(await loadStayFacts(service, stayId)) : email
  const mail = renderEmail(msg, PORTAL, appUrl())
  if (!mailOn()) {
    await logStay(service, stayId, 'email_not_sent', { body: `${msg.subject} (to the ${who}: no email sender yet, STAYS_SMTP_PASSWORD)`, data: { to: who, count: list.length } })
    return 'failed'
  }
  let errors: (string | null)[]
  try {
    const from = process.env.STAYS_EMAIL_FROM!
    errors = await smtpSendAll({
      host: process.env.STAYS_SMTP_HOST!, port: Number(process.env.STAYS_SMTP_PORT || 465),
      username: from, password: process.env.STAYS_SMTP_PASSWORD!, from, fromName: PORTAL,
    }, list.map(t => ({ to: t, ...mail })))
  } catch (e) {
    errors = list.map(() => (e instanceof Error ? e.message : String(e)))
  }
  const failed = errors.filter(Boolean).length
  await logStay(service, stayId, failed ? 'email_not_sent' : 'email', {
    body: failed ? `${msg.subject} (to the ${who}: ${errors.find(Boolean)?.slice(0, 200)})` : `${msg.subject} (to the ${who})`,
    data: { to: who, count: list.length, failed },
  })
  // Every guest email carries their private link: those it reached have had one sent
  const reached = list.filter((_, i) => !errors[i])
  if (who === 'guest' && reached.length) {
    await service.from('stay_people').update({ link_sent_at: new Date().toISOString() }).eq('stay_id', stayId).in('email', reached).is('link_sent_at', null)
  }
  return failed ? 'failed' : 'sent'
}

/**
 * Who gets the team's emails. The shared address(es) in instance config stays.teamEmail (→ STAYS_TEAM_EMAIL,
 * comma-separated) when set, so bookings reach one inbox the team shares; otherwise every admin and the hospitality
 * lead(s), by their account emails. sendStayMessage still leaves out anyone on the stay itself
 */
export async function teamEmails(service: SupabaseClient): Promise<string[]> {
  const shared = (process.env.STAYS_TEAM_EMAIL ?? '').split(',').map(s => s.trim()).filter(Boolean)
  if (shared.length) return shared
  // The hospitality lead: leads of a circle with the "hosting" duty (step 2)
  const { data: hosting } = await service.from('circles').select('slug').contains('duties', ['hosting']).is('archived_at', null)
  const { data: admins } = await service.from('user_profiles').select('id').eq('role', 'admin')
  const { data: leads } = hosting?.length
    ? await service.from('user_profiles').select('id').eq('role', 'circle_lead').overlaps('lead_circles', hosting.map(c => c.slug))
    : { data: [] }
  const ids = [...new Set([...(admins ?? []), ...(leads ?? [])].map(p => p.id as string))].slice(0, 20)
  const emails = await Promise.all(ids.map(async id => (await service.auth.admin.getUserById(id)).data.user?.email ?? null))
  return emails.filter((e): e is string => !!e)
}

/**
 * A team email that isn't about one stay (the agreements can't be read): to teamEmails(), logged to the Worker's logs
 * instead of a stay's log. Never throws; false when it wasn't sent
 */
export async function sendTeamNotice(service: SupabaseClient, msg: StayMessage): Promise<boolean> {
  try {
    const list = [...new Set((await teamEmails(service)).map(t => realEmail(t)?.toLowerCase() ?? '').filter(Boolean))]
    if (!list.length || !mailOn()) {
      console.warn(`[stays] team email not sent (${!list.length ? 'no team address' : 'no email sender yet, STAYS_SMTP_PASSWORD'}): ${msg.subject}`)
      return false
    }
    const from = process.env.STAYS_EMAIL_FROM!
    const mail = renderEmail(msg, PORTAL, appUrl())
    const errors = await smtpSendAll({
      host: process.env.STAYS_SMTP_HOST!, port: Number(process.env.STAYS_SMTP_PORT || 465),
      username: from, password: process.env.STAYS_SMTP_PASSWORD!, from, fromName: PORTAL,
    }, list.map(t => ({ to: t, ...mail })))
    const failed = errors.find(Boolean)
    if (failed) console.warn(`[stays] team email not sent: ${msg.subject} (${failed.slice(0, 200)})`)
    return !failed
  } catch (e) {
    console.warn(`[stays] team email not sent: ${msg.subject} (${e instanceof Error ? e.message : e})`)
    return false
  }
}

export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')

/** Every email of the people on a stay: what they typed and their account's, lowercased */
async function stayPeopleEmails(service: SupabaseClient, stayId: string): Promise<Set<string>> {
  const { data: people } = await service.from('stay_people').select('email, profile_id').eq('stay_id', stayId)
  const out = new Set<string>()
  for (const p of (people ?? []) as { email: string | null; profile_id: string | null }[]) {
    if (p.email) out.add(p.email.trim().toLowerCase())
    if (p.profile_id) {
      const { data } = await service.auth.admin.getUserById(p.profile_id)
      if (data.user?.email) out.add(data.user.email.trim().toLowerCase())
    }
  }
  return out
}
