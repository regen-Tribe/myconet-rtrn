import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/core/lib/supabase/server'
import { STAYS_ON } from '../lib/config'
import { stayAccess } from '../lib/server'
import type { StayAccess } from '../lib/types'

/** For Admin › Stays' routes: the module is on and the caller is signed in and on the team (or an admin, with `admin`) */
export async function staysTeamApi(opts: { admin?: boolean } = {}): Promise<{ mine: SupabaseClient; userId: string; access: StayAccess } | NextResponse> {
  if (!STAYS_ON) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const mine = await createClient()
  const { data: { user } } = await mine.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const access = await stayAccess(mine, user.id)
  if (opts.admin ? !access.admin : !access.host) {
    return NextResponse.json({ error: opts.admin ? 'Only an admin can do this.' : 'Stays are for admins and the hospitality lead.' }, { status: 403 })
  }
  return { mine, userId: user.id, access }
}
