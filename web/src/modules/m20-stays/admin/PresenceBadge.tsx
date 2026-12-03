import { Icon } from '@/core/components/v4'
import { day } from '../lib/show'
import type { ContactRow } from './contacts-server'
import '../panel.css'

export const PRESENCE: Record<'on_site' | 'away' | 'test', string> = { on_site: 'On site', away: 'Away', test: 'Test account' }

/** The badge's own words, so it never reads like the status pill beside it (QA, 29 Nov: an Approved row also said
 *  "On site"): the team marked them so, over what the bookings say */
const MARKED: Record<'on_site' | 'away' | 'test', string> = { on_site: 'Marked on site', away: 'Marked away', test: 'Test account' }

/** Where they are by the team's word (member tiers' override), when it differs from the bookings: a square tag with a
 *  pin, not a pill (status pills are round and filled) */
export function PresenceBadge({ p, compact = false }: { p: ContactRow['presence']; compact?: boolean }) {
  if (!p) return null
  const words = `${MARKED[p.kind]}${p.endsOn ? ` to ${day(p.endsOn)}` : ''}`
  // In the grid, only the pin (the name needs the width); the words are its label and tooltip, and in the panel
  return (
    <span className={`pp-pres pp-pres--${p.kind}${compact ? ' pp-pres--compact' : ''}`} title={`${words}: where they are, by the team's word${p.note ? ` (${p.note})` : ''}`} aria-label={compact ? words : undefined} role={compact ? 'img' : undefined}>
      <Icon name="pin" size={12} />{compact ? null : words}
    </span>
  )
}
