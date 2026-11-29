import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { COMMUNITY_NAME } from '@/core/lib/instance'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { logStay, openByToken } from '@/modules/m20-stays/lib/server'
import { setAvatar } from '@/modules/m20-stays/lib/photo'

/**
 * "Create your Protopia Portal account", on the private link (anyone on the stay with an email): sets a password on
 * their placeholder profile, so they can sign in with the email the link went to (opening it proved the email).
 * Only ever for a placeholder: an email that already has an account is told to sign in. With the stay's deposit
 * checked, they become a member (stays_promote).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { token } = await params
  const { password } = await req.json().catch(() => ({})) as { password?: string }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) return NextResponse.json({ error: 'Choose a password of at least 8 characters.' }, { status: 400 })
  const service = createServiceClient()
  const opened = await openByToken(service, token)
  if (!opened?.person.profile_id || !opened.person.email) return NextResponse.json({ error: 'Open the link from your email first.' }, { status: 409 })
  const { person, stay } = opened

  const { data: got } = await service.auth.admin.getUserById(person.profile_id!)
  const user = got.user
  if (!user || user.email?.toLowerCase() !== person.email) return NextResponse.json({ error: 'Something doesn\'t match. Write to us on WhatsApp.' }, { status: 409 })
  if (user.email_confirmed_at && !user.user_metadata?.placeholder) return NextResponse.json({ ok: true, exists: true })

  const { error } = await service.auth.admin.updateUserById(user.id, {
    password, email_confirm: true, user_metadata: { ...user.user_metadata, placeholder: false },
  })
  if (error) return NextResponse.json({ error: 'Could not make your account. Please try again.' }, { status: 500 })
  await service.rpc('stays_promote', { p_profile: user.id })
  // Who sees you, as the booker chose it in the booking (shared unless they made it private): their own switch, now
  // that the account is theirs (Sonia, 28 Nov: "the show my profile should be another slide … default is it is shared")
  if (person.is_booker && typeof stay.answers?.show_profile === 'boolean') {
    const { error: shown } = await service.from('user_profiles').update({ show_to_members: stay.answers.show_profile }).eq('id', user.id)
    if (shown) await logStay(service, stay.id, 'warning', { body: `Couldn't keep their "Show me to other members" choice: ${shown.message}` })
  }
  // The photo from their booking becomes their profile photo when they have none yet (then the profile's rules apply)
  const { data: mine } = await service.from('stay_people').select('photo_path').eq('id', person.id).maybeSingle()
  const path = (mine as { photo_path?: string | null } | null)?.photo_path
  if (path) {
    const { data: prof } = await service.from('user_profiles').select('avatar_url').eq('id', user.id).maybeSingle()
    if (!prof?.avatar_url) {
      const { data: file } = await service.storage.from('stay-photos').download(path)
      if (file) await setAvatar(service, user.id, { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type || 'image/jpeg' })
    }
  }
  await logStay(service, stay.id, 'changed', { body: `${person.first_name} made their ${COMMUNITY_NAME} Portal account`, data: { person: person.id } })
  return NextResponse.json({ ok: true, email: person.email })
}
