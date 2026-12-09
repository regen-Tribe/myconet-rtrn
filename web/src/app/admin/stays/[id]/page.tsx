import { notFound } from 'next/navigation'
import { loadStay, requireStaysTeam } from '@/modules/m20-stays/admin/admin-server'
import { StayPage } from '@/modules/m20-stays/admin/StayPage'
import { StaysLocked } from '@/modules/m20-stays/admin/StaysLocked'
import { STAY_SETTINGS } from '@/modules/m20-stays/lib/config'
import '@/modules/m20-stays/stays-admin.css'

/** Admin › People › one stay (the address stays /admin/stays/<id>: emails and links point here) */
export default async function AdminStayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const gate = await requireStaysTeam(`/admin/stays/${id}`)
  if ('locked' in gate) return <StaysLocked />
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const d = await loadStay(gate.supabase, id)
  if (!d) notFound()
  return <StayPage d={d} access={gate.access} meetLink={STAY_SETTINGS?.meetLink ?? ''} holdDays={STAY_SETTINGS?.holdDays ?? 3} />
}
