import { day } from '../lib/show'
import type { ContactRow } from './contacts-server'
import '../panel.css'

export const PRESENCE: Record<'on_site' | 'away' | 'test', string> = { on_site: 'On site', away: 'Away', test: 'Test account' }

/** Where they are by the team's word (member tiers' override), when it differs from the bookings */
export function PresenceBadge({ p }: { p: ContactRow['presence'] }) {
  if (!p) return null
  return <span className={`pp-pres pp-pres--${p.kind}`} title={p.note}>{PRESENCE[p.kind]}{p.endsOn ? ` to ${day(p.endsOn)}` : ''}</span>
}
