/**
 * The private link: /stay/<token>. The token is 32 random bytes (base64url); the database keeps only its SHA-256
 * (stay_links.hash), so a copy of the database can't open anyone's request. Each email carries a link of its own and
 * the older ones keep working; a lost link gets a new one. Web Crypto only, so it runs in the Worker and in Node.
 */

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function newToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)))
}

/** A token's shape, checked before anything is looked up */
export const looksLikeToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t)

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export const stayLink = (appUrl: string, token: string) => `${appUrl.replace(/\/$/, '')}/stay/${token}`
