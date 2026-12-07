import { cache } from 'react'
import { BRANDING_SELECT, NO_BRANDING, type Branding } from './branding'
import type { Db } from '@/core/types/database'

/** The community's logo and banner, fetched once per request. */
export const loadBranding = cache(async (supabase: Db): Promise<Branding> => {
  const { data } = await supabase.from('community_settings').select(BRANDING_SELECT).maybeSingle()
  return (data) ?? NO_BRANDING
})
