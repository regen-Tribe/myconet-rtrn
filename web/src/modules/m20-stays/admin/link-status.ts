import { dayAt } from '../lib/show'
import type { StayEventRow, StayPersonRow } from '../lib/types'

/**
 * The booker's private link, as Admin says it: opened, sent (an email that really went out, or a link the team copied),
 * or not sent, and why when the last email to them failed (QA, 29 Nov: "Sent, not opened yet" for emails the log said
 * were never sent). `events` newest first, as the stay page reads them.
 */
export function linkStatus(b: Pick<StayPersonRow, 'link_opened_at' | 'link_sent_at'>, events: Pick<StayEventRow, 'kind' | 'data'>[]): string {
  if (b.link_opened_at) return `Opened ${dayAt(b.link_opened_at)}`
  const last = events.find(e => (e.kind === 'email' || e.kind === 'email_not_sent') && e.data?.to === 'guest')
  if (last?.kind === 'email_not_sent') return b.link_sent_at ? 'Sent before, not opened yet; the last email failed (see the log)' : 'Not sent: the email failed (see the log)'
  return b.link_sent_at ? 'Sent, not opened yet' : 'Not sent'
}
