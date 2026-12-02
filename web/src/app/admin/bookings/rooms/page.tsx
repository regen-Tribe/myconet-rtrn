import { notFound } from 'next/navigation'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { renderBookingsAdmin } from '@/modules/m20-stays/admin/StaysAdminPage'

/** Admin › Bookings › Rooms: the places to stay, their prices, photos and approval, who stays where, room requests */
export default async function AdminRoomsPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  if (!STAYS_ON) notFound()
  return renderBookingsAdmin('rooms', { item: (await searchParams).item })
}
