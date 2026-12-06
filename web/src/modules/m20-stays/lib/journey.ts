/**
 * The guest's five steps, the same on Your stay, the next step, My dashboard and the private page (Sonia, 6 Dec,
 * option C of the stay journey: "Request · Confirmed · Booked · Paid · Here"). Guest words, never the team's statuses
 * (LEXICON: Status): Booked is signed with the deposit in; Paid is nothing left to pay. Pure: client and server.
 */
import type { Stage } from './stages'

export const STAY_STEPS = ['Request', 'Confirmed', 'Booked', 'Paid', 'Here'] as const
/** Whose move it is on the current step: theirs (green), the team's (yellow), or nobody's (nothing to do) */
export type Turn = 'me' | 'us' | 'none'
/** Where a stay is: the current step (0–4; 5 once here or gone, every step done) and whose move it is */
export interface StayPos { at: number; turn: Turn }

/** Where the stay is on the five steps. Null for a cancelled or declined stay (no journey to show) */
export function stayPos(stage: Stage, o: { due?: number | null; waiting?: boolean } = {}): StayPos | null {
  switch (stage) {
    case 'lead': case 'new': case 'talking': case 'call_booked': case 'waiting_list': return { at: 1, turn: 'us' }
    case 'confirmed': return { at: 2, turn: o.waiting ? 'us' : 'me' }
    case 'deposit_paid': case 'fully_paid': case 'arriving':
      // A payment they said they made is the team's to check first; then what's still to pay is theirs
      return o.waiting ? { at: 3, turn: 'us' } : o.due && o.due > 0 ? { at: 3, turn: 'me' } : { at: 4, turn: 'none' }
    case 'on_site': case 'left': return { at: 5, turn: 'none' }
    default: return null
  }
}

