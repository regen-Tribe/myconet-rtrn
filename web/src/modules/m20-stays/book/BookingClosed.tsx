import { COMMUNITY_NAME } from '@/core/lib/instance'

/** The public booking link before it's open (no Turnstile yet): one line on what to do instead (decision #79) */
export function BookingClosed() {
  return (
    <div className="sp">
      <section className="sp-card">
        <h1>Booking online opens soon</h1>
        <p>Until then, write to us on WhatsApp to plan your stay, or sign in to your {COMMUNITY_NAME} Portal account and plan it there.</p>
        <div className="sp-actions"><a className="sb-go" href="/auth/login?redirectTo=%2Fbook">Sign in</a><a className="sp-quiet" href="/about">About {COMMUNITY_NAME}</a></div>
      </section>
    </div>
  )
}
