import { renderBookings } from '@/modules/m15-bookings/BookingsPage'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { renderBookingsAdmin } from '@/modules/m20-stays/admin/StaysAdminPage'

/** Admin › Bookings. With Stays on, the team's Availability and Occupancy sheet (Sonia, 28 Nov): Calendar (a month by bed,
 *  ?month=YYYY-MM), Arriving & leaving (?view=arrivals), Work-trade (?view=work-trade; the old ?view=contributions too),
 *  Rooms and Tools & spaces. Without it, booking requests and the inventory */
export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<{ item?: string; view?: string; month?: string }> }) {
  const { item, view, month } = await searchParams
  if (STAYS_ON) return renderBookingsAdmin(view === 'arrivals' ? 'arrivals' : view === 'work-trade' || view === 'contributions' ? 'work-trade' : 'calendar', { month })
  return renderBookings('amenities', { tab: 'manage', item }, { admin: true })
}
