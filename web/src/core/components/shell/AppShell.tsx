'use client'
import { StayButtons } from '@/modules/m20-stays/StayButtons'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import AppTopBar from '@/core/components/shell/AppTopBar'
import AppSideNav from '@/core/components/shell/AppSideNav'
import MenuV4 from '@/core/components/shell/MenuV4'
import TabBarV4 from '@/core/components/shell/TabBarV4'
import type { MenuState } from '@/core/lib/menu-server'
import AppFooter from '@/core/components/shell/AppFooter'
import { ProfileCompletionProvider } from '@/core/contexts/ProfileCompletion'
import AssistantChat from '@/modules/assistant/AssistantChat'
import FocusShell from '@/core/components/shell/FocusShell'
import StaysShell from '@/modules/m20-stays/book/StaysShell'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { DESIGN_REVIEW, JOIN_AT_ONCE } from '@/core/lib/instance'
import { isJoiningOrAbove } from '@/core/lib/roles'

/** `menu` is set only for the v4 look (layout.tsx): the v4 menu and phone tab bar replace AppSideNav. */
/** `navCollapsed` comes from the `navCollapsed` cookie (layout.tsx), so the slim menu is slim from the first paint. */
export default function AppShell({ children, role, isLoggedIn = false, menu = null, navCollapsed: initialCollapsed = false }: {
  children: React.ReactNode; role: string; isLoggedIn?: boolean; menu?: MenuState | null; navCollapsed?: boolean
}) {
  const pathname = usePathname()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [navCollapsed, setNavCollapsed] = useState(initialCollapsed)

  useEffect(() => {
    // Moves an older choice (kept only in this browser) to the cookie, once
    try {
      const old = localStorage.getItem('navCollapsed')
      if (old !== null) {
        localStorage.removeItem('navCollapsed')
        document.cookie = `navCollapsed=${old === '1' ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`
        setNavCollapsed(old === '1')
      }
    } catch {}
  }, [])

  // The phone drawer closes when you go to another page (also with the back button) and on Escape
  const [drawerPath, setDrawerPath] = useState(pathname)
  if (drawerPath !== pathname) { setDrawerPath(pathname); setMobileNavOpen(false) }
  useEffect(() => {
    if (!mobileNavOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileNavOpen])

  const toggleDesktopNav = () =>
    setNavCollapsed(prev => {
      const next = !prev
      document.cookie = `navCollapsed=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`
      return next
    })

  if (pathname.startsWith('/auth/')) {
    return <>{children}</>
  }

  // Joining at once (decision #107): each screen is the whole phone screen, with its own top bar
  if (JOIN_AT_ONCE && pathname === '/join') return <>{children}</>

  // Start joining is one focused flow (Sonia, 24 Nov: "isolate more while providing links to read more"): no menu,
  // tab bar or assistant around it, only the community's mark and a way out
  if (DESIGN_REVIEW && pathname === '/join') {
    // Joined, or every join step done (the application is sent): "Back to Dashboard" instead of "Continue later"
    const done = isLoggedIn && (isJoiningOrAbove(role) || (!!menu?.progress?.length && menu.progress.every(p => p.done)))
    return <FocusShell isLoggedIn={isLoggedIn} joined={done}>{children}</FocusShell>
  }

  // Booking a stay and its private link open on their own (M20, only with "stays.requests" on). Signed in, a stay's
  // private page keeps the portal's menu (Sonia, 29 Nov: "the navbar disappears in this view"); the booking wizard
  // and "lost your link" stay on their own for everyone
  const ownStayPage = isLoggedIn && pathname.startsWith('/stay/') && pathname !== '/stay/lost'
  if (STAYS_ON && (pathname === '/book' || pathname.startsWith('/stay/')) && !ownStayPage) {
    return <StaysShell isLoggedIn={isLoggedIn} pathname={pathname}>{children}</StaysShell>
  }

  return (
    <ProfileCompletionProvider>
      <div className={`app-shell-layout${navCollapsed ? ' nav-collapsed' : ''}${menu ? ' shell-v4' : ''}`}>
        <AppTopBar
          role={isLoggedIn ? role : undefined}
          signedIn={isLoggedIn}
          me={menu?.me ?? null}
          onMobileNavToggle={() => setMobileNavOpen(o => !o)}
          mobileNavOpen={mobileNavOpen}
          onDesktopNavToggle={toggleDesktopNav}
          navCollapsed={navCollapsed}
        />
        {menu ? (
          <MenuV4
            mobileOpen={mobileNavOpen}
            onClose={() => setMobileNavOpen(false)}
            role={role}
            isLoggedIn={isLoggedIn}
            state={menu}
            collapsed={navCollapsed}
            onToggleCollapse={toggleDesktopNav}
          />
        ) : (
          <AppSideNav
            mobileOpen={mobileNavOpen}
            onClose={() => setMobileNavOpen(false)}
            initialRole={role}
            isLoggedIn={isLoggedIn}
          />
        )}
        <main className={menu ? 'v4-main' : undefined} style={{ overflowY: 'auto', background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
          {/* Phones: Join the portal / Stay with us / Your stay under the top bar (computers have it in the menu); not on the
              Dashboard, which has its own, nor in Admin */}
          {menu?.cta && pathname !== '/dashboard' && !pathname.startsWith('/admin') && !pathname.startsWith('/stay/') && <StayButtons cta={menu.cta} size="sm" className="stb-strip" />}
          <div style={{ flex: 1 }}>{children}</div>
          <AppFooter />
        </main>
      </div>

      <AssistantChat isLoggedIn={isLoggedIn} />

      {menu && <TabBarV4 newcomer={menu.journey !== 2} signedIn={isLoggedIn} menuOpen={mobileNavOpen} onMenu={() => setMobileNavOpen(o => !o)} />}

      {mobileNavOpen && (
        <div
          className="mobile-nav-backdrop"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
    </ProfileCompletionProvider>
  )
}
