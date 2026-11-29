import { notFound } from 'next/navigation'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { renderBookingsAdmin } from '@/modules/m20-stays/admin/StaysAdminPage'

/** Admin › Bookings › Tools & spaces: their requests and inventory (the rooms are Rooms) */
export default async function AdminToolsPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  if (!STAYS_ON) notFound()
  return renderBookingsAdmin('tools', { item: (await searchParams).item })
}
