import { EARLY } from './stages'
import type { StayRow } from './types'

/**
 * A request doesn't hold a room: only confirming books it. So two open requests can want the same room on the same
 * nights; admins see a warning on both until one is confirmed (the database then refuses the other's confirm).
 * Returns, for each stay id, the refs of the other open requests that clash with it.
 */
export function requestClashes(stays: Pick<StayRow, 'id' | 'ref' | 'item_id' | 'check_in' | 'check_out' | 'stage'>[]): Map<string, string[]> {
  const open = stays.filter(s => s.item_id && s.check_in && s.check_out && (EARLY.includes(s.stage) || s.stage === 'waiting_list'))
  const out = new Map<string, string[]>()
  for (let i = 0; i < open.length; i++) {
    for (let j = i + 1; j < open.length; j++) {
      const a = open[i], b = open[j]
      // [check_in, check_out): leaving the day someone arrives is fine
      if (a.item_id === b.item_id && a.check_in! < b.check_out! && b.check_in! < a.check_out!) {
        out.set(a.id, [...(out.get(a.id) ?? []), b.ref])
        out.set(b.id, [...(out.get(b.id) ?? []), a.ref])
      }
    }
  }
  return out
}
