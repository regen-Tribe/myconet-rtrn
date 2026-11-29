import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { Geist, Geist_Mono, Inter, Inter_Tight } from 'next/font/google'
import './globals.css'
// The v4 look on phones; after globals.css so it can adjust it (rules only apply with data-design="v4")
import './v4-mobile.css'
// The design review's look (rules only apply with data-review on <html>: "designReview": true)
import './v4-review.css'
import AppShell from '@/core/components/shell/AppShell'
import { createClient } from '@/core/lib/supabase/server'
import { loadCircleRows } from '@/core/lib/circles-server'
import { CirclesProvider } from '@/core/components/CirclesProvider'
import { loadBranding } from '@/core/lib/branding-server'
import { BrandingProvider } from '@/core/components/BrandingProvider'
import { COMMUNITY_NAME, DESIGN, DESIGN_REVIEW, JOIN_AT_ONCE } from '@/core/lib/instance'
import { loadMenuState } from '@/core/lib/menu-server'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { loadMyStay, stayCta } from '@/modules/m20-stays/lib/my-stay'
import { isJoiningOrAbove } from '@/core/lib/roles'
import { loadMyTier, TIER_LABEL } from '@/core/lib/tiers'

// Geist is only used by the Blueprint wizard (wizard.css), so it isn't preloaded on every page
const geist = Geist({ subsets: ['latin'], variable: '--font-geist', preload: false })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', preload: false })
// The v4 look (DESIGN-SYSTEM.md › v4): Inter for text, Inter Tight for headings
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const interTight = Inter_Tight({ subsets: ['latin'], variable: '--font-inter-tight' })

// With joining at once, people read "<community> Portal", never MyCoNet (LEXICON.md › Joining; Sonia, 28 Nov): the tab,
// and the link preview an invite link shows on WhatsApp
const TITLE = JOIN_AT_ONCE ? `${COMMUNITY_NAME} Portal` : `${COMMUNITY_NAME} · MyCoNet`
const DESCRIPTION = JOIN_AT_ONCE
  ? `The ${COMMUNITY_NAME} Portal: where the people of ${COMMUNITY_NAME} meet, plan and decide together.`
  : `The member portal for ${COMMUNITY_NAME}, a regenerative neighborhood. Connect, plan, and build together.`

// The link preview (WhatsApp, Slack, social media) uses the community's share image, else its banner
export async function generateMetadata(): Promise<Metadata> {
  const branding = await loadBranding(await createClient())
  const image = branding.share_image_url ?? branding.banner_url
  return {
    metadataBase: process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL) : undefined,
    title: TITLE,
    description: DESCRIPTION,
    openGraph: {
      type: 'website', siteName: COMMUNITY_NAME, title: TITLE, description: DESCRIPTION, url: '/',
      ...(image ? { images: [{ url: image, width: 1200, height: 630, alt: COMMUNITY_NAME }] } : {}),
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: TITLE, description: DESCRIPTION, ...(image ? { images: [image] } : {}) },
    icons: branding.logo_url ? { icon: branding.logo_url, apple: branding.logo_url } : undefined,
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const [{ data: { user } }, circles, branding] = await Promise.all([supabase.auth.getUser(), loadCircleRows(supabase), loadBranding(supabase)])

  let role = 'explorer'
  let me: { name: string; avatar: string | null; username: string | null; tier?: string | null } | null = null
  if (user) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role, first_name, last_name, username, avatar_url')
      .eq('id', user.id)
      .maybeSingle()
    role = profile?.role ?? 'explorer'
    me = profile ? {
      name: [profile.first_name, profile.last_name].filter(Boolean).join(' ') || profile.username || 'You',
      avatar: profile.avatar_url ?? null, username: profile.username ?? null,
    } : null
    // Member tiers on: explorers, joining members and members are shown where they are (Explorer · Guest · On site ·
    // Extended community, LEXICON.md › Members); leads and admins keep their role
    if (me && DESIGN === 'v4' && ['explorer', 'joining', 'member'].includes(role)) {
      const t = await loadMyTier(supabase, user.id)
      if (t) me.tier = TIER_LABEL[t.tier]
    }
  }
  // The v4 menu's next step and counts, and who you are for its foot (only for the v4 look)
  // Join the portal / Stay with us / Your stay as buttons (Sonia, 28 Nov), by who's looking and their own stay
  const cta = DESIGN === 'v4' && STAYS_ON ? stayCta(!!user, isJoiningOrAbove(role), user ? await loadMyStay(supabase, user.id) : null) : null
  const menu = DESIGN === 'v4' ? { ...await loadMenuState(supabase, user?.id ?? null, role), me, cta } : null

  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}${DESIGN ? ` ${inter.variable} ${interTight.variable}` : ''}`} data-design={DESIGN || undefined} data-review={DESIGN_REVIEW ? '' : undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{
          __html: `(function(){var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t;})()`
        }} />
      </head>
      <body>
        <BrandingProvider branding={branding}>
          <CirclesProvider rows={circles}>
            <AppShell role={role} isLoggedIn={!!user} menu={menu} navCollapsed={(await cookies()).get('navCollapsed')?.value === '1'}>{children}</AppShell>
          </CirclesProvider>
        </BrandingProvider>
      </body>
    </html>
  )
}
