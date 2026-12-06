import { createClient } from '@/core/lib/supabase/server'
import { redirect } from 'next/navigation'
import WelcomeV4 from '@/modules/home/WelcomeV4'
import { JOIN_AT_ONCE } from '@/core/lib/instance'

export default async function LandingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // One home per role (design review): a visitor gets the Welcome (what the portal is for, Create account;
  // Sonia, 24 Nov), a signed-in person the Dashboard
  if (user) redirect('/dashboard')
  // Joining at once: the Welcome is the onboarding's first screen (decision #107)
  if (JOIN_AT_ONCE) redirect('/join')
  return <WelcomeV4 />
}
