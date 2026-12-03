/**
 * The emails' images from the portal's own address (28 Nov: images from Supabase storage helped send the first
 * emails in the new layout to Spam, so #264 left the logo and place photos out). `emailImageUrl` turns a public
 * `branding` bucket URL into `<portal>/email-img/<path>`; `serveEmailImage` (route `/email-img/[...path]`) streams
 * that object with long cache headers. Never an open proxy: one bucket, and only the community's mark
 * (`NEXT_PUBLIC_BRAND_MARK`) and the places' photos (`booking_items.photo_url`); anything else is a 404.
 */
import { createClient } from '@supabase/supabase-js'
import { STAYS_ON } from './config'

const SUPABASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const BUCKET = 'branding'
const PREFIX = `/storage/v1/object/public/${BUCKET}/`
const BRAND_MARK = process.env.NEXT_PUBLIC_BRAND_MARK || ''

/** The object's key in the bucket ("items/glass-1.jpg", decoded) when the URL is a public file of that bucket */
function keyOf(url: string): string | null {
  if (!SUPABASE) return null
  try {
    const u = new URL(url)
    if (u.origin !== new URL(SUPABASE).origin || !u.pathname.startsWith(PREFIX)) return null
    return decodeURIComponent(u.pathname.slice(PREFIX.length)) || null
  } catch { return null }
}

/** Where an email shows this image: the portal's own address, or null (no image) */
export function emailImageUrl(url: string | null | undefined, siteUrl: string): string | null {
  if (!url || !siteUrl) return null
  try {
    if (new URL(url, siteUrl).host === new URL(siteUrl).host) return url
  } catch { return null }
  const key = keyOf(url)
  return key ? `${siteUrl}/email-img/${key.split('/').map(encodeURIComponent).join('/')}` : null
}

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } })

export async function serveEmailImage(path: string[]): Promise<Response> {
  const key = path.join('/')
  if (!STAYS_ON || !key || path.some(p => !p || p === '.' || p === '..')) return notFound()
  const allowed = new Set<string>()
  const mark = keyOf(BRAND_MARK)
  if (mark) allowed.add(mark)
  if (mark !== key) {
    try {
      // The places' photo URLs are public (anyone may read them), so the anon key is enough
      const { data } = await createClient(SUPABASE, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '', { auth: { persistSession: false } }).from('booking_items').select('photo_url').not('photo_url', 'is', null)
      for (const r of data ?? []) { const k = keyOf(r.photo_url as string); if (k) allowed.add(k) }
    } catch { return notFound() }
  }
  if (!allowed.has(key)) return notFound()
  const upstream = await fetch(`${SUPABASE}${PREFIX}${path.map(encodeURIComponent).join('/')}`).catch(() => null)
  const type = upstream?.headers.get('content-type') ?? ''
  if (!upstream?.ok || !type.startsWith('image/')) return notFound()
  return new Response(upstream.body, {
    headers: {
      'Content-Type': type,
      // A week everywhere (Gmail's image proxy, browsers, Cloudflare); a replaced photo gets a new file name
      'Cache-Control': 'public, max-age=604800, s-maxage=604800',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
