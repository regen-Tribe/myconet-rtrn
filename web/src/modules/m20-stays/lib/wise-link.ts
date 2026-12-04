/**
 * A Wise payment link for one payment, built from the community's own Wise link (instance config "stays.wise.payMe").
 * Sonia, 1 Dec: "can we have it set for a specific receive amount based on the booking $ amount?"
 *
 * Wise's payer page (/pay/me/<name> for a personal Wisetag, /pay/business/<name> for a business) reads `amount`,
 * `currency` and `description` from the link: with an amount and a currency the account can receive, the amount step is
 * filled in and locked; the description is the payment's note (at most 40 characters). Wise documents this for business
 * links only; for a personal Wisetag it was read from Wise's page code (1 Dec 2026), so an admin's own link for the stay
 * always wins over this one. Client-safe: no server imports.
 */

/** Wise's limit on the payment's note */
const DESCRIPTION_MAX = 40

/**
 * The base link from the config's value: a Wisetag ("yourname" or "@yourname"), or a full https://wise.com/pay/me/…
 * or /pay/business/… link (any query is dropped). '' when the value is none of these.
 */
export function wiseBase(payMe: string | null | undefined): string {
  const v = (payMe ?? '').trim()
  if (!v) return ''
  const tag = v.replace(/^@/, '')
  if (/^[A-Za-z0-9._-]{2,40}$/.test(tag)) return `https://wise.com/pay/me/${tag}`
  const m = v.match(/^https:\/\/(?:www\.)?wise\.com\/pay\/(me|business)\/([A-Za-z0-9._-]{2,60})\/?(?:[?#].*)?$/)
  return m ? `https://wise.com/pay/${m[1]}/${m[2]}` : ''
}

/**
 * The link for this payment: the amount (rounded to cents), the stay's currency and the reference (the code first, so
 * cutting it at 40 keeps the code). '' with no base link or nothing to pay.
 */
export function wisePayLink(payMe: string | null | undefined, amount: number, currency: string, reference: string): string {
  const base = wiseBase(payMe)
  if (!base || !(amount > 0) || !currency) return ''
  const q = new URLSearchParams({
    amount: String(Math.round(amount * 100) / 100),
    currency: currency.toUpperCase(),
  })
  const note = reference.trim().slice(0, DESCRIPTION_MAX).trim()
  if (note) q.set('description', note)
  // Spaces as %20, not "+": the same on every reader of the link
  return `${base}?${q.toString().replace(/\+/g, '%20')}`
}
