/**
 * One colour per status, used the same way everywhere (Sonia, 28 Nov: "the organization of the legend / filtering with
 * color coding should be more clear"): the pills, the filter chips (which are the legend), the Pipeline's columns and
 * the Calendar's bars. Colours live in status.css as `--st-bg` / `--st-ink` on `.stc--<status>`.
 * The chips are grouped by phase: Asking · Booked · On site · Done (Waitlist is Asking: nothing is booked yet).
 */
import type { Status } from '../lib/stages'
import type { ContactRow } from './contacts-server'

export const PHASES: { key: string; label: string; statuses: Status[] }[] = [
  { key: 'asking', label: 'Asking', statuses: ['lead', 'new', 'talking', 'call_booked', 'waiting_list'] },
  { key: 'booked', label: 'Booked', statuses: ['confirmed', 'deposit_paid', 'fully_paid', 'arriving'] },
  { key: 'here', label: 'On site', statuses: ['on_site'] },
  { key: 'done', label: 'Done', statuses: ['left', 'not_coming', 'declined'] },
]

/** The class that gives an element its status's colours (as --st-bg and --st-ink) */
export const stc = (s: Status) => `stc stc--${s}`

/**
 * The order rows come in when nothing else is asked for (Sonia, 28 Nov: "from top Applied, then Fully paid, then
 * Staying, in order from which ones require action"): requests to answer, then stays waiting on money, then ready to
 * arrive, then who is here, then the closed ones. Group by status uses it too.
 */
export const ACTION_ORDER: Status[] = [
  'new', 'talking', 'call_booked', 'lead', 'confirmed', 'deposit_paid', 'waiting_list', 'fully_paid', 'arriving',
  'on_site', 'left', 'not_coming', 'declined',
]
/** Where a row's status sits in ACTION_ORDER (no stay goes last) */
export const actionRank = (s: Status | null | undefined) => (s ? ACTION_ORDER.indexOf(s) : ACTION_ORDER.length)

/** A row's status for the chips, the order and Group by: its stay's, or On site for someone the team marked On site
 *  who has no stay (who lives here, like the team); null = no stay */
export const rowStatus = (r: Pick<ContactRow, 'stay' | 'presence'>): Status | null => r.stay?.status ?? (r.presence?.kind === 'on_site' ? 'on_site' : null)
