import { redirect } from 'next/navigation'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'

/** Places is Admin › Bookings again (Sonia, 28 Nov): its tools and spaces are a tab there */
export default async function AdminPlacesPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { item } = await searchParams
  const q = item ? `?item=${encodeURIComponent(item)}` : ''
  redirect(STAYS_ON ? `/admin/bookings/tools${q}` : `/admin/bookings${q}`)
}
