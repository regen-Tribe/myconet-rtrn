import { cache } from 'react'
import { CIRCLE_SELECT, CIRCLE_SELECT_NO_ICON, circleSet, type Circle, type CircleSet } from './circles'
import type { Db } from '@/core/types/database'

/** The community's circles, fetched once per request. */
export const loadCircleRows = cache(async (supabase: Db): Promise<Circle[]> => {
  const { data, error } = await supabase.from('circles').select(CIRCLE_SELECT)
  if (!error) return (data ?? [])
  // A community that hasn't applied the circles.icon migration yet keeps its circles
  const old = await supabase.from('circles').select(CIRCLE_SELECT_NO_ICON)
  return (old.data ?? [])
})

export async function loadCircles(supabase: Db): Promise<CircleSet> {
  return circleSet(await loadCircleRows(supabase))
}
