import { createClient } from '@/core/lib/supabase/server'
import { redirect } from 'next/navigation'
import { isAdmin, isCircleAdmin } from '@/core/lib/roles'
import UsersAdminClient from '@/modules/admin/UsersAdminClient'
import { loadUsersAdmin } from '@/modules/admin/users-server'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { stayAccess } from '@/modules/m20-stays/lib/server'
import { PeopleHead } from '@/modules/m20-stays/admin/StaysAdminPage'
import '@/modules/m20-stays/stays-admin.css'

/** Admin › People › Roles (was Permissions and Users): roles, the circles each person leads and is in, and the join
 *  questions. Circle leads look; admins change. Without Stays it's Admin › People itself */
export default async function AdminRolesPage() {
  if (!STAYS_ON) redirect('/admin/people')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle()
  const role = profile?.role ?? 'explorer'
  if (!isCircleAdmin(role)) redirect('/dashboard')
  const team = await stayAccess(supabase, user.id)
  const roles = <UsersAdminClient {...await loadUsersAdmin(supabase)} title="Roles" readOnly={!isAdmin(role)} embedded={team.admin || team.host} />
  // The stays team sees Roles as a tab of People; another circle lead sees the page on its own
  return team.admin || team.host ? <div className="v4-page sty"><PeopleHead on="roles" />{roles}</div> : roles
}
