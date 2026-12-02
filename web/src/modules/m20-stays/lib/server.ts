/**
 * Stays on the server: placeholder profiles, the log, the private link. Server only: every function here takes the
 * service-role client (core/lib/supabase/service.ts), which skips the database's rules, so each caller checks who
 * is asking first (an admin, the signed-in booker, or the holder of a private link).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { COMMUNITY_NAME } from '@/core/lib/instance'
import { hashToken, looksLikeToken, newToken } from './tokens'
import type { StayAccess, StayEventKind, StayPersonRow, StayRow } from './types'

const cleanEmail = (e: string) => e.trim().toLowerCase()
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * The profile for this person: their own if the email has an account, otherwise a new placeholder (a profile with
 * `approved = false`, v4.118: in bookings and the calendar, not in Members, search or counts). A placeholder has no
 * password; "Create your Protopia Portal account" sets one later.
 *
 * Call it only once the email is proven (the person opened their private link) or vouched for (an admin adds the
 * stay, or the booker who proved their own email names a companion): an email typed into a public form must never
 * join someone else's profile.
 */
export async function ensurePlaceholder(admin: SupabaseClient, person: { email: string; firstName: string; lastName?: string | null }):
  Promise<{ id: string; created: boolean; placeholder: boolean }> {
  const email = cleanEmail(person.email)
  if (!EMAIL.test(email)) throw new Error('Not an email address')

  const found = await profileByEmail(admin, email)
  if (found) return { ...found, created: false }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: false,
    user_metadata: { first_name: person.firstName.trim(), last_name: person.lastName?.trim() || undefined, placeholder: true },
  })
  if (error || !data.user) {
    // Someone made the same account a moment ago: use theirs
    const again = await profileByEmail(admin, email)
    if (again) return { ...again, created: false }
    throw new Error(`Could not make a placeholder profile (${error?.message ?? 'no user'})`)
  }
  // handle_new_user made the profile row; it waits outside Members until the person or an admin says otherwise
  const { error: upd } = await admin.from('user_profiles')
    .update({ approved: false, last_name: person.lastName?.trim() || null })
    .eq('id', data.user.id)
  if (upd) throw new Error(`Placeholder made, but not hidden from Members (${upd.message})`)
  return { id: data.user.id, created: true, placeholder: true }
}

export async function profileByEmail(admin: SupabaseClient, email: string): Promise<{ id: string; placeholder: boolean } | null> {
  const { data, error } = await admin.rpc('stays_profile_by_email', { p_email: email })
  if (error) throw new Error(`Could not look up the email (${error.message})`)
  const row = (data as { id: string; placeholder: boolean }[] | null)?.[0]
  return row ? { id: row.id, placeholder: row.placeholder } : null
}

/** One line in a stay's log. `by` is null for the guest or the system. Never throws: a log line must not stop a booking */
export async function logStay(admin: SupabaseClient, stayId: string, kind: StayEventKind, opts: { by?: string | null; body?: string; data?: Record<string, unknown> } = {}) {
  const { error } = await admin.from('stay_events').insert({
    stay_id: stayId, kind, by: opts.by ?? null, body: opts.body?.slice(0, 2000) ?? null, data: opts.data ?? {},
  })
  if (error) console.error('stay log', kind, error.message)
}

/**
 * A new private link for this person (each email carries its own; older ones keep working). Returns the token, shown
 * once. `link_sent_at` says a link reached them: set here only when it's `handed` over directly (copied by the team,
 * opened from their own Dashboard); an email sets it once it's really sent (mail.ts › sendStayMessage). Admin's "Sent,
 * not opened yet" showed for emails that never went out (QA, 29 Nov)
 */
export async function issueLink(admin: SupabaseClient, personId: string, opts: { handed?: boolean } = {}): Promise<string> {
  const token = newToken()
  const { error } = await admin.from('stay_links').insert({ hash: await hashToken(token), person_id: personId })
  if (error) throw new Error(`Could not make a private link (${error.message})`)
  if (opts.handed) await admin.from('stay_people').update({ link_sent_at: new Date().toISOString() }).eq('id', personId).is('link_sent_at', null)
  return token
}

/** The person and stay a private-link token opens, or null. Marks the first opening (that confirms the email) */
export async function openByToken(admin: SupabaseClient, token: string): Promise<{ person: StayPersonRow; stay: StayRow; firstOpen: boolean } | null> {
  if (!looksLikeToken(token)) return null
  const hash = await hashToken(token)
  const { data: link } = await admin.from('stay_links').select('person_id').eq('hash', hash).maybeSingle()
  if (!link) return null
  await admin.from('stay_links').update({ last_used_at: new Date().toISOString() }).eq('hash', hash)
  const { data: person } = await admin.from('stay_people').select('*').eq('id', link.person_id).maybeSingle()
  if (!person) return null
  const { data: stay } = await admin.from('stays').select('*').eq('id', person.stay_id).maybeSingle()
  if (!stay) return null
  let firstOpen = false
  if (!person.link_opened_at) {
    // Only one opening is the first, even when two arrive at once (a browser loading the page ahead, an email scanner):
    // the one whose update finds link_opened_at still empty. Two "firsts" logged it twice and invited companions twice
    const at = new Date().toISOString()
    const { data: marked } = await admin.from('stay_people').update({ link_opened_at: at }).eq('id', person.id).is('link_opened_at', null).select('id')
    firstOpen = !!marked?.length
    person.link_opened_at = at
    if (firstOpen) await logStay(admin, stay.id, 'link_opened', { data: { person: person.id } })
  }
  return { person: person as StayPersonRow, stay: stay as StayRow, firstOpen }
}

/**
 * The first time the booker opens their link, their email is proven: join them to their profile (an earlier
 * placeholder with the same email, their account, or a new placeholder) and make the companions' placeholders.
 * Returns the booker's profile id.
 */
export async function claimOnFirstOpen(admin: SupabaseClient, stay: StayRow, person: StayPersonRow): Promise<string | null> {
  if (!person.email) return person.profile_id
  let profileId = person.profile_id
  if (!profileId) {
    const p = await ensurePlaceholder(admin, { email: person.email, firstName: person.first_name, lastName: person.last_name })
    profileId = p.id
    await admin.from('stay_people').update({ profile_id: p.id }).eq('id', person.id)
    if (person.is_booker && !stay.booker_id) await admin.from('stays').update({ booker_id: p.id }).eq('id', stay.id)
    // The account the booker made with this request (the booking's "Create account") is a placeholder until now, but
    // they haven't stayed before: say so, not "stayed before" (QA, 29 Nov)
    let madeHere = false
    if (p.placeholder && !p.created && person.is_booker && stay.answers?.account === 'join') {
      const { data } = await admin.auth.admin.getUserById(p.id)
      madeHere = data.user?.user_metadata?.password_for_stay === stay.id
    }
    await logStay(admin, stay.id, 'changed', {
      body: p.created ? 'Profile made for them (no account yet: a placeholder profile)' : madeHere ? 'Joined to the account they chose with this request' : p.placeholder ? 'Joined to their earlier placeholder: stayed before' : `Joined to their ${COMMUNITY_NAME} Portal account`,
      data: { person: person.id, profile: p.id, created: p.created },
    })
  }
  if (person.is_booker) {
    // Companions with an email get a placeholder of their own, now that the booker has proven theirs
    const { data: others } = await admin.from('stay_people').select('*').eq('stay_id', stay.id).eq('is_booker', false).is('profile_id', null)
    for (const o of (others ?? []) as StayPersonRow[]) {
      if (!o.email) continue
      try {
        const p = await ensurePlaceholder(admin, { email: o.email, firstName: o.first_name, lastName: o.last_name })
        await admin.from('stay_people').update({ profile_id: p.id }).eq('id', o.id)
      } catch (e) {
        await logStay(admin, stay.id, 'warning', { body: `No placeholder for ${o.first_name}: ${e instanceof Error ? e.message : e}` })
      }
    }
  }
  return profileId
}

/** Is this signed-in person an admin, or the hospitality lead? (The database checks the same in its rules.) */
export async function stayAccess(supabase: SupabaseClient, userId: string | null): Promise<StayAccess> {
  if (!userId) return { admin: false, host: false }
  const { data: me } = await supabase.from('user_profiles').select('role, lead_circles, first_name').eq('id', userId).maybeSingle()
  if (!me) return { admin: false, host: false }
  const first = (me.first_name as string | null)?.trim() || null
  if (me.role === 'admin') return { admin: true, host: true, me: first }
  if (me.role !== 'circle_lead') return { admin: false, host: false }
  // A lead of a circle with the "hosting" duty (step 2's circles.duties; the database's private.hosts_guests())
  const leads = (me.lead_circles ?? []) as string[]
  if (!leads.length) return { admin: false, host: false }
  const { data: hosting } = await supabase.from('circles').select('slug').contains('duties', ['hosting']).is('archived_at', null).in('slug', leads).limit(1)
  return { admin: false, host: !!hosting?.length, me: first }
}
