import { createClient } from '@/core/lib/supabase/server'
import { redirect } from 'next/navigation'

// One home per role (design review): the Welcome (/) for a visitor, the Dashboard once signed in.
// The old Home and its long module-by-module tour are gone (old look cleanup, part 2).
export default async function HomePage() {
  const { data: { user } } = await (await createClient()).auth.getUser()
  redirect(user ? '/dashboard' : '/')
}
