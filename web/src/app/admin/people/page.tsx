import { createClient } from '@/core/lib/supabase/server'
import { redirect } from 'next/navigation'
import { isAdmin, isCircleAdmin } from '@/core/lib/roles'
import UsersAdminClient from '@/modules/admin/UsersAdminClient'
import { loadUsersAdmin } from '@/modules/admin/users-server'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'
import { PEOPLE_VIEWS, renderPeople, type PeopleView } from '@/modules/m20-stays/admin/StaysAdminPage'

/**
 * Admin › People. With Stays on, the CRM (the team's CRM sheet; Sonia, 28 Nov): Applications to review, Contacts, and
 * Pipeline, Payments, Log, Months and Roles as tabs (?view=; ?everyone=1 adds people with no stay; ?tests=1 shows test accounts). Without Stays,
 * everyone's role and circles (was Permissions), for circle leads to look and admins to change.
 */
export default async function AdminPeoplePage({ searchParams }: { searchParams: Promise<{ view?: string; everyone?: string; tests?: string }> }) {
  if (STAYS_ON) {
    const { view, everyone, tests } = await searchParams
    const v = (PEOPLE_VIEWS.filter(x => x !== 'roles') as Exclude<PeopleView, 'roles'>[]).find(x => x === view) ?? 'contacts'
    return renderPeople(v, everyone === '1', tests === '1')
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle()
  const role = profile?.role ?? 'explorer'
  if (!isCircleAdmin(role)) redirect('/dashboard')
  return <UsersAdminClient {...await loadUsersAdmin(supabase)} title="People" readOnly={!isAdmin(role)} />
}
