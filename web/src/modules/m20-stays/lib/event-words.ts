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
}

export const eventLabel = (kind: string) => EVENT_LABEL[kind] ?? kind
