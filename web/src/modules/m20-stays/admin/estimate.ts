/**
 * What a stay would cost by the price list (lib/work-trade.ts › stayPrice: the place, work-trade, food), or null
 * without a priced place and dates. One function for the stay page and the People side panel, so both show the same
 * breakdown (lib/money.ts › stayMoney). Not a server file: the client pages use it on the stay they read.
 */
import { toStayPrices } from '@/modules/m15-bookings/lib/pricing'
import { stayPrice } from '../lib/work-trade'
import type { StayDetail } from './admin-server'

export function stayEstimate(d: Pick<StayDetail, 'rooms' | 'stay' | 'people' | 'staff'>) {
  const roomRow = d.rooms.find(r => r.id === d.stay.item_id)
  if (!roomRow) return null
  const priced = (r: typeof d.rooms[number]) => ({ tags: r.tags ?? [], prices: toStayPrices(r.stay_prices) })
  return stayPrice(priced(roomRow), d.rooms.map(priced), d.people.filter(p => !p.is_child).length || 1, d.stay.check_in, d.stay.check_out, d.stay.hours_per_week, { guestType: d.staff?.guest_type })
}
