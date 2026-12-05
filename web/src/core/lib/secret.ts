/**
 * Compares a secret a caller sent with the one the server holds, in the same time whatever they hold:
 * `a !== b` stops at the first different character, which tells a patient caller how much was right.
 * False when either is missing.
 */
export function sameSecret(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!given || !expected) return false
  const a = new TextEncoder().encode(given)
  const b = new TextEncoder().encode(expected)
  let diff = a.length ^ b.length
  for (let i = 0; i < b.length; i++) diff |= (a[i % (a.length || 1)] ?? 0) ^ b[i]
  return diff === 0
}

/** Where to send someone after signing in: only a path on this site ("/…", never "//…", "/\…" or "@host") */
export function safePath(path: string | null | undefined, fallback = '/home'): string {
  if (!path || !path.startsWith('/') || path.startsWith('//') || /[\\\u0000-\u001f]/.test(path)) return fallback
  return path
}
