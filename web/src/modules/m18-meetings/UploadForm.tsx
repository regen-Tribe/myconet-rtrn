'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/core/lib/supabase/client'
import { useCircles } from '@/core/components/CirclesProvider'
import { modLabel } from '@/core/lib/module-label'

const MAX_BYTES = 200 * 1024 * 1024
const MAX_TRANSCRIPT_CHARS = 400_000
const MAX_TEXT_FILE = 5 * 1024 * 1024

type Mode = 'recording' | 'transcript'

/**
 * Adding a meeting, two ways:
 * - a recording goes to the private meeting-audio bucket (under the person's id), then /api/meetings/upload sends it to Fireflies;
 * - a transcript someone already has (pasted, or a text file) goes to /api/meetings/transcript: in Meetings at once, no Fireflies.
 */
export default function UploadForm({ userId }: { userId: string }) {
  const supabase = createClient()
  const router = useRouter()
  const circles = useCircles()
  const [mode, setMode] = useState<Mode>('recording')
  const [circle, setCircle] = useState('')
  const [circleOnly, setCircleOnly] = useState(false)
  const [title, setTitle] = useState('')
  const [attendees, setAttendees] = useState('')
  const [day, setDay] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [transcript, setTranscript] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const common = () => ({
    title: title.trim(),
    attendees: attendees.split(',').map(a => a.trim()).filter(Boolean),
    circle: circle || null,
    visibility: circle && circleOnly ? 'circle' : 'community',
  })

  async function post(url: string, body: object) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const out = await res.json().catch(() => ({})) as { error?: string; id?: string }
    if (!res.ok) throw new Error(out.error || 'Something went wrong')
    return out
  }

  async function loadTextFile(f: File | undefined) {
    setError('')
    if (!f) return
    if (f.size > MAX_TEXT_FILE) return setError('That file is too big for a transcript (5 MB at most).')
    setTranscript((await f.text()).trim())
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim())
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!title.trim()) return setError('Give the meeting a title.')
    if (mode === 'transcript') {
      if (transcript.trim().length < 50) return setError('Paste the transcript (at least a few lines).')
      if (transcript.length > MAX_TRANSCRIPT_CHARS) return setError('That transcript is too long. Split it into one meeting per part.')
      setBusy(true)
      try {
        const { id } = await post('/api/meetings/transcript', { ...common(), meeting_day: day || null, transcript })
        router.push(id ? `/meetings/${id}` : '/meetings')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong')
        setBusy(false)
      }
      return
    }
    if (!file) return setError('Choose an audio file.')
    if (file.size > MAX_BYTES) return setError('That file is over 200 MB — Fireflies won’t accept it.')
    setBusy(true)
    try {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-')
      const path = `${userId}/${Date.now()}-${safe}`
      const { error: upErr } = await supabase.storage.from('meeting-audio').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false })
      if (upErr) throw new Error(upErr.message)
      await post('/api/meetings/upload', { ...common(), audio_path: path })
      router.push('/meetings')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--rule)', background: 'var(--surface)', color: 'var(--ink)', fontSize: 14, outline: 'none', fontFamily: 'inherit' }
  const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }
  const hint: React.CSSProperties = { fontSize: 12, color: 'color-mix(in srgb, var(--ink) 50%, transparent)', margin: '6px 0 0', lineHeight: 1.5 }
  const optional = <span style={{ fontWeight: 400, color: 'color-mix(in srgb, var(--ink) 50%, transparent)' }}>(optional)</span>
  const tab = (m: Mode, text: string) => (
    <button type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError('') }}
      style={{ flex: 1, padding: '9px 12px', border: 'none', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600,
        background: mode === m ? 'var(--surface)' : 'transparent', color: mode === m ? 'var(--ink)' : 'color-mix(in srgb, var(--ink) 60%, transparent)',
        boxShadow: mode === m ? '0 1px 2px color-mix(in srgb, var(--ink) 15%, transparent)' : 'none' }}>
      {text}
    </button>
  )

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 20px 80px' }}>
      <Link href="/meetings" style={{ fontSize: 13, color: 'var(--m18)', textDecoration: 'none' }}>← Meetings</Link>
      <div style={{ margin: '16px 0 24px' }}>
        <div style={{ display: 'inline-block', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--m18)', background: 'color-mix(in srgb, var(--m18) 10%, var(--surface))', padding: '3px 10px', borderRadius: 20, marginBottom: 12 }}>
          {modLabel('18', 'Meetings')}
        </div>
        <h1 style={{ fontFamily: 'var(--display)', fontSize: 28, color: 'var(--ink)', lineHeight: 1.1, margin: '0 0 8px' }}>Add a meeting</h1>
        <p style={{ fontSize: 14, color: 'color-mix(in srgb, var(--ink) 60%, transparent)', margin: 0, lineHeight: 1.5 }}>
          {mode === 'recording'
            ? 'Drop in an audio file from a meeting. It’s transcribed and summarized automatically — the notes show up in Meetings in a few minutes. No account needed beyond this portal.'
            : 'Already have the transcript? Paste it, or load a text file. The meeting is in Meetings straight away, and the assistant drafts its tasks within a couple of minutes.'}
        </p>
      </div>
      <div role="tablist" aria-label="What you have" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 8, background: 'color-mix(in srgb, var(--ink) 6%, transparent)', marginBottom: 22 }}>
        {tab('recording', 'A recording')}
        {tab('transcript', 'A transcript')}
      </div>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <label style={label} htmlFor="mt-title">Title</label>
          <input id="mt-title" style={input} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Garden circle — planning" />
        </div>
        <div>
          <label style={label} htmlFor="mt-att">Who was there <span style={{ fontWeight: 400, color: 'color-mix(in srgb, var(--ink) 50%, transparent)' }}>(optional, comma-separated)</span></label>
          <input id="mt-att" style={input} value={attendees} onChange={e => setAttendees(e.target.value)} placeholder="Sonia, Oscar, …" />
        </div>
        {mode === 'transcript' && (
          <div>
            <label style={label} htmlFor="mt-day">When it was {optional}</label>
            <input id="mt-day" type="date" style={{ ...input, width: 'auto' }} value={day} onChange={e => setDay(e.target.value)} />
            <p style={hint}>Without a date, the meeting is dated today.</p>
          </div>
        )}
        <div>
          <label style={label} htmlFor="mt-circle">Circle</label>
          <select id="mt-circle" style={input} value={circle} onChange={e => setCircle(e.target.value)}>
            <option value="">Let the assistant choose</option>
            {circles.slugs.map(c => <option key={c} value={c}>{circles.meta(c).emoji} {circles.meta(c).label}</option>)}
          </select>
          <p style={hint}>
            When the notes are ready, the assistant puts the meeting’s tasks on the board as drafts and emails the leads. Without a circle, it chooses one from what was said (a lead can change it).
          </p>
          {circle && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink-2)', marginTop: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={circleOnly} onChange={e => setCircleOnly(e.target.checked)} />
              Circle only: just this circle’s members, its leads and admins can read the notes
            </label>
          )}
        </div>
        {mode === 'recording' ? (
          <div>
            <label style={label} htmlFor="mt-file">Audio file</label>
            <input id="mt-file" type="file" accept=".mp3,.m4a,.wav,.ogg,.mp4,audio/*" onChange={e => setFile(e.target.files?.[0] ?? null)} style={{ ...input, padding: 10 }} />
            <p style={hint}>mp3, m4a, wav, ogg or mp4 · up to 200 MB</p>
          </div>
        ) : (
          <div>
            <label style={label} htmlFor="mt-transcript">Transcript</label>
            <textarea id="mt-transcript" style={{ ...input, minHeight: 240, resize: 'vertical', lineHeight: 1.5 }} value={transcript}
              onChange={e => setTranscript(e.target.value)} placeholder={'Sonia: Let’s start with the garden…\nOscar: The beds need compost by Friday.'} />
            <p style={hint}>
              Names before what each person said help the assistant know who does what. Or load a file:{' '}
              <input type="file" accept=".txt,.md,.vtt,.srt,text/plain,text/markdown,text/vtt" aria-label="Load a transcript file"
                onChange={e => loadTextFile(e.target.files?.[0])} style={{ fontSize: 12, maxWidth: '100%' }} />
            </p>
          </div>
        )}
        {error && <div style={{ fontSize: 13, color: '#b91c1c' }}>{error}</div>}
        <button type="submit" disabled={busy} style={{ padding: '11px 18px', borderRadius: 8, border: 'none', cursor: busy ? 'default' : 'pointer', background: 'var(--m18)', color: '#fff', fontSize: 14, fontWeight: 600, opacity: busy ? 0.6 : 1, alignSelf: 'flex-start', fontFamily: 'inherit' }}>
          {mode === 'recording' ? (busy ? 'Uploading…' : 'Upload & transcribe') : (busy ? 'Adding…' : 'Add meeting')}
        </button>
      </form>
    </div>
  )
}
