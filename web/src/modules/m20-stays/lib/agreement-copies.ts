/**
 * The saved copy of each agreements note (table stay_agreement_copies, server only), so Finish booking never loses the
 * agreements when the second brain can't be read: a token that lost access, a GitHub outage, a renamed note.
 *
 * · A read that works saves the note's text, version and read time, only when the text changed (one row per path).
 * · A read that fails returns that copy: lib/agreements.ts parses it as it would the live note, with the same version.
 * · The team gets one email a day per note while it fails (alerted_at), saying why ("GitHub said 404") and from when
 *   the copy is. No copy yet: the read fails as before, logged as an error, and the team is still told.
 *
 * The copy fills itself: the first read that works after the migration (20270116000000) is applied saves it. Nothing here
 * throws: without the table (migration not applied) or the database, the live read works as before.
 */
import { createServiceClient } from '@/core/lib/supabase/service'
import { sendTeamNotice } from './mail'
import { toTeamNotice } from './messages'

const DAY_MS = 24 * 3600_000
const db = () => createServiceClient().from('stay_agreement_copies')

/** The front matter's version ("0.5"), as parseNote reads it */
const versionOf = (raw: string) => /^version:\s*(.+?)\s*$/m.exec(/^---\n([\s\S]*?)\n---\n/.exec(raw)?.[1] ?? '')?.[1] ?? null

/** After a read that worked: save the text when it changed, and mark the note as reading fine again */
export async function saveCopy(path: string, raw: string): Promise<void> {
  try {
    const { data: row, error } = await db().select('raw, failing_since').eq('path', path).maybeSingle()
    if (error) throw new Error(error.message)
    const now = new Date().toISOString()
    if (row?.raw !== raw) {
      const { error: e } = await db().upsert({ path, raw, version: versionOf(raw), read_at: now, failing_since: null, last_error: null, updated_at: now })
      if (e) throw new Error(e.message)
    } else if (row.failing_since) {
      await db().update({ failing_since: null, last_error: null, updated_at: now }).eq('path', path)
      console.warn(`[stays] agreements read again from the second brain: ${path}`)
    }
  } catch (e) {
    console.warn(`[stays] agreements copy not saved (${path}): ${e instanceof Error ? e.message : e}`)
  }
}

/**
 * After a read that failed: the saved copy (null when there's none), the failure recorded, and the team told at most
 * once a day for this note. `why` is what failed in plain words ("GitHub said 404"), never a token.
 */
export async function savedCopy(path: string, why: string, o: { title: string; noteUrl: string }): Promise<string | null> {
  try {
    const { data: row, error } = await db().select('raw, read_at, failing_since').eq('path', path).maybeSingle()
    if (error) throw new Error(error.message)
    const now = new Date()
    const savedOn = row?.raw ? longDay(row.read_at as string | null) : null
    if (row?.raw) console.warn(`[stays] agreements: using the saved copy of ${path} from ${savedOn} (${why})`)
    else console.error(`[stays] agreements: no saved copy of ${path} and the read failed (${why}); Finish booking goes without it`)

    // Local dev uses the community's live database: it reads the copy but never records a failure or claims the day's
    // email, so a laptop without the token can't hold back the live portal's alert
    if (process.env.NODE_ENV !== 'production') return (row?.raw as string | null) ?? null
    // Record the failure (an insert leaves raw null: no copy yet), then claim today's email in one update, so two
    // guests at the same moment send one email
    await db().upsert({ path, failing_since: (row?.failing_since as string | null) ?? now.toISOString(), last_error: why.slice(0, 300), updated_at: now.toISOString() })
    const { data: claimed } = await db().update({ alerted_at: now.toISOString() }).eq('path', path)
      .or(`alerted_at.is.null,alerted_at.lt.${new Date(now.getTime() - DAY_MS).toISOString()}`).select('path')
    if (claimed?.length) {
      await sendTeamNotice(createServiceClient(), toTeamNotice.agreementsUnread({ ...o, path, why, savedOn }))
    }
    return (row?.raw as string | null) ?? null
  } catch (e) {
    console.error(`[stays] agreements: no saved copy of ${path} could be read (${e instanceof Error ? e.message : e}); the live read failed: ${why}`)
    return null
  }
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function longDay(d: string | null): string {
  if (!d) return 'an earlier read'
  const x = new Date(d)
  return `${x.getUTCDate()} ${MONTH[x.getUTCMonth()]} ${x.getUTCFullYear()}`
}
