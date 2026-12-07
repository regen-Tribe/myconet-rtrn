import { createClient } from '@/core/lib/supabase/server'
import { redirect } from 'next/navigation'
import { isAdmin } from '@/core/lib/roles'
import ReportsAdminClient, { type ReportRow } from '@/modules/admin/ReportsAdminClient'

export default async function AdminReportsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle()
  if (!isAdmin(profile?.role ?? '')) redirect('/dashboard')

  const { data: rows } = await supabase
    .from('bug_reports')
    .select('id, created_at, user_id, kind, message, page, browser, screenshot_path, status')
    .order('created_at', { ascending: false })
    .limit(500)

  // Who sent each one, and a link to each screenshot (private bucket, admins read; the link lasts an hour)
  const ids = [...new Set((rows ?? []).map(r => r.user_id).filter(Boolean))] as string[]
  const paths = (rows ?? []).map(r => r.screenshot_path).filter(Boolean) as string[]
  const [{ data: people }, { data: signed }] = await Promise.all([
    ids.length ? supabase.from('user_profiles').select('id, username, first_name, last_name').in('id', ids) : Promise.resolve({ data: [] }),
    paths.length ? supabase.storage.from('bug-reports').createSignedUrls(paths, 3600) : Promise.resolve({ data: [] }),
  ])
  const names = Object.fromEntries((people ?? []).map(p => [p.id, { name: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username, username: p.username }]))
  const urls = Object.fromEntries((signed ?? []).filter(s => s.signedUrl).map(s => [s.path, s.signedUrl]))

  const reports: ReportRow[] = (rows ?? []).map(r => ({
    id: r.id, created_at: r.created_at, kind: r.kind as ReportRow['kind'], message: r.message, page: r.page, browser: r.browser, status: r.status as ReportRow['status'],
    from: r.user_id ? names[r.user_id] ?? null : null,
    screenshot: r.screenshot_path ? urls[r.screenshot_path] ?? null : null,
  }))
  return <ReportsAdminClient initial={reports} />
}
