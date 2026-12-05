/**
 * Someone who opened their stay's private link, remembered on this device (localStorage), so the portal's own Sign up
 * and Sign in know who they are: name and email filled in, and Sign up makes the account from the stay (the link
 * proved the email) instead of sending a set-password email (Sonia, 30 Nov: "i applied, was approved, then clicked
 * i want to start my account - the name and email weren't prepopulated").
 *
 * The token is the private link's own, already in this browser's history. Client only; every call is safe on the
 * server and in private mode (it reads nothing there).
 */
const KEY = 'stays-guest'

export interface KnownGuest { name: string; email: string; token: string }

export function rememberGuest(g: KnownGuest) {
  try { window.localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* private mode */ }
}

export function knownGuest(): KnownGuest | null {
  try {
    const g = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<KnownGuest> | null
    return g && typeof g.email === 'string' && typeof g.token === 'string' ? { name: g.name ?? '', email: g.email, token: g.token } : null
  } catch { return null }
}

/** Sign up with the remembered guest's email: the password goes to their stay's account route. 'made' (signed in
 *  next), 'exists' (they have an account: sign in), an error to show (the password), or null (anything else: the link
 *  no longer works, or the account couldn't be made: the usual sign-up, which sends a set-password link) */
export async function accountFromStay(g: KnownGuest, password: string): Promise<{ made: boolean; exists: boolean; error?: string } | null> {
  const res = await fetch(`/api/stays/link/${encodeURIComponent(g.token)}/account`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }),
  }).catch(() => null)
  const out = res ? await res.json().catch(() => ({})) as { error?: string; exists?: boolean } : {}
  if (res?.status === 400) return { made: false, exists: false, error: out.error ?? 'Choose a password of at least 8 characters.' }
  if (!res?.ok) return null
  return { made: !out.exists, exists: !!out.exists }
}
