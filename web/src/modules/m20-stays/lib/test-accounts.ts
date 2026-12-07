import { todayKey } from './show'
import type { Db } from '@/core/types/database'

/**
 * Test accounts (member tiers' Where they are = Test account, `public.presence`) are left out of every People list and
 * count, the same way everywhere (QA, 29 Nov: the menu, the tabs and the strip each counted them differently): the
 * profiles marked test today, and every stay one of them is on (as the booker or a companion).
 */
export async function testProfiles(supabase: Db, today = todayKey()): Promise<Set<string>> {
  const { data } = await supabase.from('presence').select('profile_id, ends_on').eq('presence', 'test')
  return new Set(((data ?? [])).filter(p => !p.ends_on || p.ends_on >= today).map(p => p.profile_id))
}

export function testStayIds(
  stays: { id: string; booker_id?: string | null }[],
  people: { stay_id: string; profile_id: string | null }[],
  tests: Set<string>,
): Set<string> {
  const out = new Set<string>()
  if (!tests.size) return out
  for (const s of stays) if (s.booker_id && tests.has(s.booker_id)) out.add(s.id)
  for (const p of people) if (p.profile_id && tests.has(p.profile_id)) out.add(p.stay_id)
  return out
}
