/**
 * The team's email when someone makes an account (Sonia, 11 Dec: "are all the sign up and booking emails going to
 * protopiacr@gmail.com too? … so we are updated" → "Yes, add sign-ups"). Sent to the same inbox(es) as the booking's
 * team emails (lib/mail.ts › teamEmails), only with instance config stays.signupEmail (→ STAYS_SIGNUP_EMAIL=1).
 *
 * Two ways an account becomes someone's, each sends one email:
 * - Sign up (Join or the sign-in page): when they open the confirmation link, in /auth/callback. Each link's code
 *   works once, and only a confirmation from the last 15 minutes counts, so a later sign-in never sends it again.
 * - "Create your account" on their stay's private link (/api/stays/link/[token]/account).
 * A booker who chose a password in the booking form isn't announced: the team's "New request" email is about them.
 *
 * After the response, never throws, and never from local dev (it runs against the community's live database).
 */
import { after } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { appUrl, sendTeamNotice } from './mail'
import { toTeamNotice } from './messages'
import type { Db } from '@/core/types/database'

export const signupEmailOn = () => process.env.STAYS_SIGNUP_EMAIL === '1' && process.env.NODE_ENV === 'production'

const FRESH_MS = 15 * 60 * 1000

/** Just confirmed by their email link: confirmed in the last 15 minutes and not a guest's placeholder */
export function justConfirmed(user: User, now = Date.now()): boolean {
  const at = user.email_confirmed_at ? Date.parse(user.email_confirmed_at) : NaN
  return Number.isFinite(at) && now - at >= 0 && now - at < FRESH_MS && !user.user_metadata?.placeholder
}

export function noticeNewAccount(service: Db, user: User, fromStay: boolean) {
  if (!signupEmailOn() || !user.email) return
  const run = async () => {
    try {
      const { data: me } = await service.from('user_profiles').select('first_name, last_name, invited_by').eq('id', user.id).maybeSingle()
      const meta = user.user_metadata ?? {}
      const name = [me?.first_name ?? meta.first_name, me?.last_name ?? meta.last_name].filter(Boolean).join(' ').trim() || user.email!
      let invitedBy: string | null = null
      if (me?.invited_by) {
        const { data: by } = await service.from('user_profiles').select('first_name, last_name').eq('id', me.invited_by).maybeSingle()
        invitedBy = [by?.first_name, by?.last_name].filter(Boolean).join(' ').trim() || null
      }
      await sendTeamNotice(service, toTeamNotice.newAccount({ name, email: user.email!, invitedBy, fromStay, url: `${appUrl()}/admin/people?everyone=1` }))
    } catch (e) {
      console.warn(`[stays] new account email not sent: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  try { after(run) } catch { void run() }
}
