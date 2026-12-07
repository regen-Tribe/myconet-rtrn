/**
 * Adding a meeting (a recording or a transcript) — server only. Both routes let in the same people as the
 * Meetings pages (joining members and above) and read the same fields. The row is written with the service
 * role: people can't insert meetings themselves, so nobody can hand the agent a row it would treat as ready.
 */
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/core/lib/supabase/server'
import { isJoiningOrAbove } from '@/core/lib/roles'
import type { Db } from '@/core/types/database'

export type MeetingAdder = { supabase: Db; user: User }

/** The person, when they may add meetings; else the reply to send */
export async function meetingAdder(): Promise<MeetingAdder | { error: string; status: number }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in', status: 401 }
  const { data: profile } = await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle()
  if (!isJoiningOrAbove(profile?.role ?? 'explorer')) return { error: 'Joining members and above can add meetings.', status: 403 }
  return { supabase, user }
}

/** Title, who was there, the day, and the circle (only a live one), as sent by the form */
export async function meetingFields(supabase: Db, body: Record<string, unknown>) {
  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 300) : 'Untitled meeting'
  const attendees = Array.isArray(body.attendees) ? body.attendees.filter((a): a is string => typeof a === 'string').map(a => a.trim().slice(0, 100)).filter(Boolean).slice(0, 50) : []
  // A day ("2026-11-28") is kept at noon UTC, so it's the same day in every community's time zone
  const day = typeof body.meeting_day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.meeting_day) ? body.meeting_day : null
  const meetingDate = day ? `${day}T12:00:00Z` : typeof body.meeting_date === 'string' && body.meeting_date ? body.meeting_date : null
  // Optional: without one, the agent chooses the circle from what was said
  const circleAsked = typeof body.circle === 'string' && body.circle ? body.circle : null
  const { data: circleRow } = circleAsked
    ? await supabase.from('circles').select('slug').eq('slug', circleAsked).is('archived_at', null).maybeSingle()
    : { data: null }
  const circle = (circleRow?.slug as string | undefined) ?? null
  const visibility: 'circle' | 'community' = body.visibility === 'circle' && circle ? 'circle' : 'community'
  return { title, attendees, meeting_date: meetingDate, circle, circle_source: circle ? 'person' as const : null, visibility }
}
