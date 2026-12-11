import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { openByToken } from '@/modules/m20-stays/lib/server'
import { finishAccount, goodPassword } from '@/modules/m20-stays/lib/account'
import { noticeNewAccount } from '@/modules/m20-stays/lib/signup-notice'

/**
 * "Create your Protopia Portal account", on the private link (anyone on the stay with an email): sets a password on
 * their placeholder profile, so they can sign in with the email the link went to (opening it proved the email).
 * Only ever for a placeholder: an email that already has an account is told to sign in. With the stay's deposit
 * checked, they become a member (stays_promote). The booking's own "Create account" ends the same way (lib/account.ts).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { token } = await params
  const { password } = await req.json().catch(() => ({})) as { password?: string }
  if (!goodPassword(password)) return NextResponse.json({ error: 'Choose a password of at least 8 characters.' }, { status: 400 })
  const service = createServiceClient()
  const opened = await openByToken(service, token)
  if (!opened?.person.profile_id || !opened.person.email) return NextResponse.json({ error: 'Open the link from your email first.' }, { status: 409 })
  const { person, stay } = opened

  const { data: got } = await service.auth.admin.getUserById(person.profile_id!)
  const user = got.user
  if (!user || user.email?.toLowerCase() !== person.email) return NextResponse.json({ error: 'Something doesn\'t match. Reply to any email from us and we\'ll sort it out.' }, { status: 409 })
  // Only an account nobody has signed in to yet: one that has been signed in to is theirs, even while still marked a
  // placeholder (a sign-in by email link doesn't clear the mark), so the link never sets its password
  if (user.last_sign_in_at || (user.email_confirmed_at && !user.user_metadata?.placeholder)) return NextResponse.json({ ok: true, exists: true })

  try { await finishAccount(service, user, person, stay, password) } catch {
    return NextResponse.json({ error: 'Could not make your account. Please try again.' }, { status: 500 })
  }
  noticeNewAccount(service, user, true)
  return NextResponse.json({ ok: true, email: person.email })
}
