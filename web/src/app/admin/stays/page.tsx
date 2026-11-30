import { redirect } from 'next/navigation'

/** The old Admin › Stays: Admin is now People and Bookings (Sonia, 28 Nov). Each old tab opens where it lives now;
 *  a stay's own page (/admin/stays/<id>) and Add (/admin/stays/new) keep their addresses */
export default async function AdminStaysPage({ searchParams }: { searchParams: Promise<{ view?: string; everyone?: string; month?: string }> }) {
  const { view, everyone, month } = await searchParams
  if (view === 'pipeline' || view === 'payments' || view === 'log' || view === 'months') redirect(`/admin/people?view=${view}`)
  if (view === 'calendar') redirect(`/admin/bookings${month ? `?month=${encodeURIComponent(month)}` : ''}`)
  if (view === 'arrivals') redirect('/admin/bookings?view=arrivals')
  if (view === 'contributions') redirect('/admin/bookings?view=work-trade')
  redirect(everyone === '1' ? '/admin/people?everyone=1' : '/admin/people')
}
