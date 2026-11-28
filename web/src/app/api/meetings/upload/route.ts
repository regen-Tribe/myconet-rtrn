import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { moduleOn } from '@/core/lib/modules'
import { uploadAudio } from '@/modules/m18-meetings/lib/fireflies'
import { meetingAdder, meetingFields } from '@/modules/m18-meetings/lib/new-meeting'

// After the browser puts a recording in meeting-audio/<user id>/…: records the meeting and
// sends Fireflies a signed link (2 h). Fireflies calls /api/fireflies-webhook when it's transcribed.
export async function POST(req: NextRequest) {
  if (!moduleOn('meetings')) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const who = await meetingAdder()
  if ('error' in who) return NextResponse.json({ error: who.error }, { status: who.status })
  const { user } = who

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Bad JSON' }, { status: 400 }) }
  const audioPath = typeof body.audio_path === 'string' ? body.audio_path : ''
  if (!audioPath || !audioPath.startsWith(`${user.id}/`)) return NextResponse.json({ error: 'Invalid audio path' }, { status: 400 })
  const fields = await meetingFields(who.supabase, body)
  const { title, attendees, meeting_date: meetingDate } = fields

  const admin = createServiceClient()
  const { data: row, error } = await admin.from('meeting_transcripts')
    .insert({ ...fields, audio_path: audioPath, created_by: user.id, status: 'processing' })
    .select('id').single()
  if (error || !row) return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 500 })

  const { data: signed, error: signErr } = await admin.storage.from('meeting-audio').createSignedUrl(audioPath, 7200)
  if (signErr || !signed?.signedUrl) {
    await admin.from('meeting_transcripts').update({ status: 'error', error: 'Could not sign audio URL' }).eq('id', row.id)
    return NextResponse.json({ error: 'Could not sign audio URL' }, { status: 500 })
  }

  const secret = process.env.FIREFLIES_WEBHOOK_SECRET || ''
  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
  const webhook = `${origin}/api/fireflies-webhook${secret ? `?key=${encodeURIComponent(secret)}` : ''}`
  try {
    const r = await uploadAudio({ url: signed.signedUrl, title, clientReferenceId: row.id, webhook, attendees: attendees.map(a => ({ displayName: a })), meetingDate })
    if (!r.success) throw new Error(r.message || 'uploadAudio returned success=false')
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Fireflies upload failed'
    await admin.from('meeting_transcripts').update({ status: 'error', error: message }).eq('id', row.id)
    return NextResponse.json({ error: message }, { status: 502 })
  }
  return NextResponse.json({ id: row.id })
}
