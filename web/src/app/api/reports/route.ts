import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/core/lib/supabase/server'
import { createServiceClient } from '@/core/lib/supabase/service'
import { isAdmin } from '@/core/lib/roles'
import { saveNote, secondBrainOn } from '@/modules/m18-meetings/lib/second-brain'

/**
 * Report a bug (the menu under your name in the top bar) and Admin › Reports.
 * POST: anyone signed in sends a bug or a feature request, with the screenshot taken when they clicked.
 * PATCH: an admin marks one done (or new again).
 * Each report is also a note in the second brain (knowledge.reportsFolder) when it's on, so agents can pick it up.
 * The note has the words and the page, never the screenshot or the person's name: a screenshot can show members'
 * personal data, so it stays in the private bucket and the note links to Admin › Reports.
 */

type Kind = 'bug' | 'feature'
type Status = 'new' | 'done'
interface Row { id: string; created_at: string; kind: Kind; message: string; page: string | null; status: Status }

const MAX_SCREENSHOT = 3 * 1024 * 1024
const KIND_LABEL: Record<Kind, string> = { bug: 'Bug', feature: 'Feature request' }

const folder = () => (process.env.KNOWLEDGE_REPORTS_FOLDER || 'operations/reports').replace(/^\/+|\/+$/g, '')
const notePath = (r: Row) => `${folder()}/${r.created_at.slice(0, 10)} ${r.kind} ${r.id.slice(0, 8)}.md`

function buildNote(r: Row, appUrl: string): string {
  const first = r.message.split('\n')[0].slice(0, 80)
  return [
    '---',
    `title: ${JSON.stringify(`${KIND_LABEL[r.kind]}: ${first}`)}`,
    `date: ${r.created_at.slice(0, 10)}`,
    `type: ${r.kind === 'bug' ? 'bug-report' : 'feature-request'}`,
    `status: ${r.status}`,
    'visibility: members',
    'source: portal',
    `portal: ${appUrl}/admin/reports#${r.id}`,
    '---',
    '',
    `# ${KIND_LABEL[r.kind]}: ${first}`,
    '',
    r.status === 'done' ? '**Done.**\n' : '',
    `- **Page:** ${r.page ? `\`${r.page}\`` : 'not known'}`,
    `- **Sent:** ${r.created_at.slice(0, 16).replace('T', ' ')} UTC`,
    `- **Screenshot and who sent it:** [Admin › Reports](${appUrl}/admin/reports#${r.id}) (admins only)`,
    '',
    '## What they wrote',
    '',
    r.message,
    '',
  ].join('\n')
}

async function writeNote(r: Row, req: NextRequest) {
  if (!secondBrainOn()) return
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
  try {
    await saveNote(notePath(r), buildNote(r, appUrl), `${KIND_LABEL[r.kind]} ${r.status === 'done' ? 'done' : 'reported'} in the portal`)
  } catch (e) {
    // The report is saved in the portal either way; the note can be written again when it's marked done
    console.error('report note:', e)
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to send a report.' }, { status: 401 })

  const body = await req.json().catch(() => null) as { kind?: string; message?: string; page?: string; browser?: string; screenshot?: string } | null
  const kind: Kind = body?.kind === 'feature' ? 'feature' : 'bug'
  const message = (body?.message ?? '').trim().slice(0, 4000)
  if (!message) return NextResponse.json({ error: 'Say what happened, or what you would like.' }, { status: 400 })

  const id = crypto.randomUUID()
  let screenshotPath: string | null = null
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(body?.screenshot ?? '')
  if (m) {
    const bytes = Buffer.from(m[1], 'base64')
    if (bytes.length <= MAX_SCREENSHOT) {
      // Without the picture if it can't be stored: the words still reach the team
      try {
        const path = `${user.id}/${id}.jpg`
        const { error } = await createServiceClient().storage.from('bug-reports').upload(path, bytes, { contentType: 'image/jpeg' })
        if (error) throw error
        screenshotPath = path
      } catch (e) {
        console.error('report screenshot:', e instanceof Error ? e.message : e)
      }
    }
  }

  const row = {
    id, kind, message,
    page: body?.page?.slice(0, 500) ?? null,
    browser: body?.browser?.slice(0, 500) ?? null,
    screenshot_path: screenshotPath,
    user_id: user.id,
  }
  // As the person (RLS: their own); they can't read it back, so the id is made here
  const { error } = await supabase.from('bug_reports').insert(row)
  if (error) {
    console.error('report:', error.message)
    return NextResponse.json({ error: 'It didn’t send. Try again in a moment.' }, { status: 500 })
  }

  await writeNote({ ...row, created_at: new Date().toISOString(), status: 'new' }, req)
  return NextResponse.json({ ok: true, screenshot: !!screenshotPath })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const { data: me } = await supabase.from('user_profiles').select('role').eq('id', user.id).maybeSingle()
  if (!isAdmin(me?.role ?? '')) return NextResponse.json({ error: 'Only admins.' }, { status: 403 })

  const body = await req.json().catch(() => null) as { id?: string; status?: string } | null
  const status: Status = body?.status === 'done' ? 'done' : 'new'
  const { data, error } = await supabase.from('bug_reports').update({ status }).eq('id', body?.id ?? '')
    .select('id, created_at, kind, message, page, status').maybeSingle()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Not found.' }, { status: 400 })

  await writeNote(data as Row, req)
  return NextResponse.json({ ok: true })
}
