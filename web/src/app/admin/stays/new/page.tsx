import { requireStaysTeam, type RoomRow } from '@/modules/m20-stays/admin/admin-server'
import { AddStay } from '@/modules/m20-stays/admin/AddStay'
import { StaysLocked } from '@/modules/m20-stays/admin/StaysLocked'
import '@/modules/m20-stays/stays-admin.css'

/** Admin › People › Add a person or a stay (admins and the hospitality lead: entering a request, not approving it) */
export default async function AddStayPage() {
  const gate = await requireStaysTeam()
  if ('locked' in gate) return <StaysLocked />
  const { data } = await gate.supabase.from('booking_items').select('id, name').eq('category', 'accommodation').eq('is_active', true).order('name')
  const rooms = (data ?? []) as RoomRow[]
  return <AddStay rooms={rooms} />
}
