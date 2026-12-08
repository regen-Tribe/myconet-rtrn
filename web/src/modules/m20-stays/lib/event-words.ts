/**
 * What each entry of a stay's log is called, one list for the stay page, the side panel, People's "last touch" and
 * Months (Sonia, 28 Nov: "make sure each word / term we are using is uniform in all places"; the four lists said
 * Approved, Confirmed and Stage for the same entries). Words as in LEXICON.md: Status (never Stage), Approved (the
 * team's yes; guests read Confirmed), private link.
 */
export const EVENT_LABEL: Record<string, string> = {
  created: 'Request came in', stage: 'Status changed', note: 'Note', whatsapp: 'WhatsApp', call: 'Call', next_step: 'Next step set',
  email: 'Email sent', email_not_sent: 'Email not sent', link_sent: 'Private link sent', link_opened: 'Private link opened',
  changed: 'Changed', confirmed: 'Approved', declined: 'Declined', cancelled: 'Cancelled', deal: 'Deal', agreed: 'Agreed',
  paid: 'Says they paid', wise: 'Wise received', checked: 'Payment checked', matched: 'Payment matched', warning: 'Warning',
  dates_asked: 'Asked for other dates', dates_answered: 'Other dates answered',
}

export const eventLabel = (kind: string) => EVENT_LABEL[kind] ?? kind

/**
 * A log entry's text as shown, for entries written in older words (QA, 29 Nov: "Placeholder profile made" read as
 * jargon). New entries are written in these words already (lib/server.ts, the confirm route).
 */
export function eventBody(body: string): string {
  if (/^Placeholder profile made( for the booker)?$/.test(body)) return `Profile made for ${body.endsWith('booker') ? 'the booker' : 'them'} (no account yet: a placeholder profile)`
  return body
}
