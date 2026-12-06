import type { SupabaseClient } from '@supabase/supabase-js'
import { todayKey } from '../lib/show'
import type { StaysData } from './admin-server'

/**
 * Test accounts (the team's word, public.presence = 'test') are left out of Bookings like they are out of People
 * (decision #116): the Calendar's bars, Arriving & leaving, Work-trade and the tab counts. The same rule People uses:
 * a profile marked Test account, until its end date if it has one.
 */
export async function loadTestProfiles(supabase: SupabaseClient): Promise<Set<string>> {
  const today = todayKey()
  const { data } = await supabase.from('presence').select('profile_id, ends_on').eq('presence', 'test')
  return new Set(((data ?? []) as { profile_id: string; ends_on: string | null }[])
    .filter(p => !p.ends_on || p.ends_on >= today).map(p => p.profile_id))
}

/** Whether a test account is on the stay: the team isn't emailed about it, as the daily job leaves it out */
export async function isTestStay(admin: SupabaseClient, stayId: string): Promise<boolean> {
  const tests = await loadTestProfiles(admin)
  if (!tests.size) return false
  const { data } = await admin.from('stay_people').select('profile_id').eq('stay_id', stayId).not('profile_id', 'is', null)
  return ((data ?? []) as { profile_id: string }[]).some(p => tests.has(p.profile_id))
}

/** The stays data without any stay that has a test account on it (their people, payments and charges too) */
export function withoutTests(data: StaysData, tests: Set<string>): StaysData {
  if (!tests.size) return data
  const hidden = new Set(data.people.filter(p => p.profile_id && tests.has(p.profile_id)).map(p => p.stay_id))
  if (!hidden.size) return data
  return {
    ...data,
    stays: data.stays.filter(s => !hidden.has(s.id)),
    people: data.people.filter(p => !hidden.has(p.stay_id)),
    staff: data.staff.filter(s => !hidden.has(s.stay_id)),
    payments: data.payments.filter(p => !hidden.has(p.stay_id)),
    charges: (data.charges ?? []).filter(c => !hidden.has(c.stay_id)),
  }
}
