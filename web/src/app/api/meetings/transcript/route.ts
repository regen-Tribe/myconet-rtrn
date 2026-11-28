import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { moduleOn } from '@/core/lib/modules'
import { meetingAdder, meetingFields } from '@/modules/m18-meetings/lib/new-meeting'

/** Longest transcript kept (about 6 hours of talk); the agent reads the first part of it */
const MAX_CHARS = 400_000

// A transcript someone already has (pasted, or a text file): no Fireflies. The meeting is in Meetings at
// once, ready to read; the sweep (every 2 minutes) has the agent draft its tasks and write its notes, the
// same as for a recording once Fireflies is done.
export async function POST(req: NextRequest) {
  if (!moduleOn('meetings')) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const who = await meetingAdder()
  if ('error' in who) return NextResponse.json({ error: who.error }, { status: who.status })

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Bad JSON' }, { status: 400 }) }
  const transcript = typeof body.transcript === 'string' ? body.transcript.replace(/\r\n?/g, '\n').trim() : ''
  if (transcript.length < 50) return NextResponse.json({ error: 'Paste the transcript (at least a few lines).' }, { status: 400 })
  if (transcript.length > MAX_CHARS) return NextResponse.json({ error: 'That transcript is too long. Split it into one meeting per part.' }, { status: 400 })
  const fields = await meetingFields(who.supabase, body)

  const { data: row, error } = await createServiceClient().from('meeting_transcripts')
    .insert({ ...fields, transcript, created_by: who.user.id, status: 'done', source: 'app_transcript' })
    .select('id').single()
  if (error || !row) return NextResponse.json({ error: error?.message || 'Could not save the meeting' }, { status: 500 })
  return NextResponse.json({ id: row.id })
}
