import type { NextConfig } from 'next'
import { loadInstance } from './scripts/instance.mjs'

const instance = loadInstance()
// The v4 look: from instance/config.jsonc, as the build's NEXT_PUBLIC_DESIGN (core/lib/instance.ts)
const V4 = (process.env.NEXT_PUBLIC_DESIGN ?? instance.design ?? '') === 'v4'
// The Stays module (modules/m20-stays/lib/config.ts): Admin is then Bookings and People
const STAYS = instance.stays?.requests === true

// Sent with every page and API answer (static files get the same from public/_headers): no other site may show the
// portal in a frame, browsers don't guess content types, other sites learn only our address, and https only
const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
]

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }]
  },
  // Also set here so `next dev` shows the right name without a generated env file
  env: { NEXT_PUBLIC_COMMUNITY_NAME: instance.displayName },
  images: {
    remotePatterns: [
      // Avatars and other uploads come from this community's Supabase storage
      { protocol: 'https', hostname: new URL(instance.supabase.url).hostname },
    ],
  },
  // Every module's address matches its name (LEXICON.md). The old addresses live on in
  // second-brain notes, meeting emails and shared links, so they redirect for good.
  async redirects() {
    const moved: [string, string][] = [
      ['/network/seeks', '/members/requests'],
      ['/network', '/members'],
      ['/ops', '/operations'],
      ['/contributions', '/achievements'],
      ['/events', '/calendar'],
      ['/org', '/circles'],
      // The v4 menu (Sonia, 19 Nov) renames four pages; only communities with the v4 look move
      ...(V4
        ? [
            ['/blueprint', '/about'],
            ['/accommodation', '/amenities'],
            ['/resources', '/amenities'],
            ['/stays', '/amenities'],
            ['/bookings', '/amenities'],
            // Admin organised around what the team does (Sonia, 28 Nov): Bookings is Places, Permissions (and Users) is People
            // Admin is People and Bookings (Sonia, 28 Nov): Users and Permissions are People › Roles (which opens People
            // itself when Stays is off)
            ...(STAYS
              ? [['/admin/users', '/admin/people/roles'], ['/admin/permissions', '/admin/people/roles']]
              : [['/admin/users', '/admin/permissions']]),
          ] as [string, string][]
        : [
            ['/stays', '/accommodation'],
            ['/bookings', '/resources'],
          ] as [string, string][]),
    ]
    return moved.flatMap(([from, to]) => [
      { source: from, destination: to, permanent: true },
      { source: `${from}/:path*`, destination: `${to}/:path*`, permanent: true },
    ])
  },
}

export default nextConfig

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
