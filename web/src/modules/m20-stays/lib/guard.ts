/**
 * The public booking link makes profiles and sends emails, so it is guarded (proposal › End to end):
 * Cloudflare Turnstile (when the community set it up) and limits per email and per address. Server only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { STAY_SETTINGS } from './config'

const LIMITS = {
  request: { ipHour: 5, ipDay: 15, emailDay: 3 },
  lost_link: { ipHour: 10, ipDay: 30, emailDay: 3 },
} as const

async function sha(v: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`myconet-stays:${v}`))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export const clientIp = (req: Request) =>
  req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || ''

/**
 * The public booking link is open only with Turnstile set up: the site key (instance config stays.turnstileSiteKey) and
 * the TURNSTILE_SECRET_KEY secret. Without both it stays closed; signed-in "Plan a stay" still works. (Local dev: use
 * Cloudflare's test keys, 1x00000000000000000000AA and 1x0000000000000000000000000000000AA.)
 */
export const publicBookingOpen = () => !!STAY_SETTINGS?.turnstileSiteKey && !!process.env.TURNSTILE_SECRET_KEY

/** Turnstile's answer (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) */
export async function turnstileOk(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!STAY_SETTINGS?.turnstileSiteKey || !secret) return false
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
    })
    const out = await res.json() as { success?: boolean }
    return out.success === true
  } catch {
    return false
  }
}

/** Counts this request against the limits and records it. Returns words for the person when they're over */
export async function withinLimits(service: SupabaseClient, kind: 'request' | 'lost_link', ip: string, email: string | null): Promise<string | null> {
  const L = LIMITS[kind]
  const ipHash = ip ? await sha(`ip:${ip}`) : null
  const emailHash = email ? await sha(`email:${email.trim().toLowerCase()}`) : null
  const hourAgo = new Date(Date.now() - 3600e3).toISOString()
  const dayAgo = new Date(Date.now() - 86400e3).toISOString()
  const count = async (col: 'ip_hash' | 'email_hash', v: string, since: string) => {
    const { count: n } = await service.from('stay_request_log').select('id', { count: 'exact', head: true }).eq('kind', kind).eq(col, v).gte('at', since)
    return n ?? 0
  }
  if (ipHash && (await count('ip_hash', ipHash, hourAgo) >= L.ipHour || await count('ip_hash', ipHash, dayAgo) >= L.ipDay)) {
    return 'Too many requests from here today. Please try again tomorrow, or write to us on WhatsApp.'
  }
  if (emailHash && await count('email_hash', emailHash, dayAgo) >= L.emailDay) {
    return 'We already have requests from this email today. Open the link we sent you to see or change them.'
  }
  await service.from('stay_request_log').insert({ kind, ip_hash: ipHash, email_hash: emailHash })
  return null
}
