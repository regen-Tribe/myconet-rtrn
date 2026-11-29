/**
 * The private link (/stay/<token>), server side: who opened it, what they may see, and what happens the first time.
 * Everything here runs with the service role, after the token has been checked; it shows only what the people on
 * the stay entered themselves (anyone holding the link can open it).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { appUrl, sendStayMessage } from '../lib/mail'
import { toGuest } from '../lib/messages'
import { claimOnFirstOpen, issueLink, logStay, openByToken } from '../lib/server'
import { stayLink } from '../lib/tokens'
import type { StayPaymentRow, StayPersonRow, StayRow } from '../lib/types'
import { STAY_SETTINGS } from '../lib/config'
import { balanceDue } from '../lib/deal'
import { loadAgreements, stayValues } from '../lib/agreements'
import type { BookValues } from './BookFlow'
import type { FinishExtras } from './FinishFlow'

export interface PrivateView {
  stay: StayRow
  me: StayPersonRow
  people: Pick<StayPersonRow, 'id' | 'first_name' | 'last_name' | 'is_booker' | 'is_child' | 'age' | 'email'>[]
  roomName: string | null
  phone: string | null
  payments: StayPaymentRow[]
  /** The values to start "Change your request" from */
  values: BookValues
}

export async function openPrivate(service: SupabaseClient, token: string): Promise<PrivateView | null> {
  const opened = await openByToken(service, token)
  if (!opened) return null
  const { stay, person, firstOpen } = opened

  if (firstOpen) {
    // Opening the link proves the email: join them to their profile (an earlier placeholder, their account, or a new one)
    try { await claimOnFirstOpen(service, stay, person) } catch (e) {
      await logStay(service, stay.id, 'warning', { body: `No profile yet: ${e instanceof Error ? e.message : e}` })
    }
    // Companions' invites go out only now, so the form can't be used to email strangers
    if (person.is_booker) await inviteCompanions(service, stay, person)
  }
  return privateView(service, stay.id, person.id)
}

export async function inviteCompanions(service: SupabaseClient, stay: StayRow, booker: StayPersonRow) {
  const { data: others } = await service.from('stay_people').select('*').eq('stay_id', stay.id).eq('is_booker', false).eq('is_child', false).is('link_sent_at', null)
  for (const o of (others ?? []) as StayPersonRow[]) {
    if (!o.email) continue
    const t = await issueLink(service, o.id)
    await sendStayMessage(service, stay.id, [o.email], toGuest.addedBy(booker.first_name, stay, stayLink(appUrl(), t)), 'guest')
  }
}

export async function privateView(service: SupabaseClient, stayId: string, personId: string): Promise<PrivateView | null> {
  const { data: stay } = await service.from('stays').select('*').eq('id', stayId).maybeSingle()
  const { data: me } = await service.from('stay_people').select('*').eq('id', personId).maybeSingle()
  if (!stay || !me) return null
  const { data: people } = await service.from('stay_people').select('id, first_name, last_name, is_booker, is_child, age, email').eq('stay_id', stayId).order('sort_order')
  const booker = (people ?? []).find(p => p.is_booker)
  const [{ data: item }, { data: contact }, { data: payments }] = await Promise.all([
    stay.item_id ? service.from('booking_items').select('name').eq('id', stay.item_id).maybeSingle() : Promise.resolve({ data: null }),
    booker ? service.from('stay_contacts').select('phone').eq('person_id', booker.id).maybeSingle() : Promise.resolve({ data: null }),
    service.from('stay_payments').select('*').eq('stay_id', stayId).order('created_at'),
  ])
  const s = stay as StayRow
  const others = (people ?? []).filter(p => !p.is_booker)
  const values: BookValues = {
    checkIn: s.check_in ?? '', checkOut: s.check_out ?? '', itemId: s.item_id ?? '', nothingFree: s.nothing_free, wish: s.wish ?? '',
    booker: { firstName: booker?.first_name ?? '', lastName: booker?.last_name ?? '', email: booker?.email ?? '', isChild: false, age: '' },
    others: others.map(p => ({ firstName: p.first_name, lastName: p.last_name ?? '', email: p.email ?? '', isChild: p.is_child, age: p.age?.toString() ?? '' })),
    phone: contact?.phone ?? '',
    contribute: s.hours_per_week ? true : s.hours_per_week === null && s.skills.length === 0 ? false : null,
    hoursPerWeek: s.hours_per_week, skills: s.skills,
    // "Yes: where and how long", "Yes" or "No"; anything else typed (by hand) reads as Yes with that text
    ...experienceOf(s.answers.exchange_experience),
    dailyWork: s.answers.daily_work ?? '', about: s.answers.about ?? '', whatBrings: s.answers.what_brings_you ?? '',
    heardFrom: s.answers.heard_from ?? '', showProfile: !!s.answers.show_profile, noWhatsapp: !!s.answers.no_whatsapp,
  }
  return {
    stay: s, me: me as StayPersonRow,
    // A companion's link shows names only: emails are the booker's to see (they typed them)
    people: (people ?? []).map(p => ({ ...p, email: (me as StayPersonRow).is_booker || p.id === personId ? p.email : null })),
    roomName: (item as { name?: string } | null)?.name ?? null,
    // Only the booker sees the number they gave
    phone: (me as StayPersonRow).is_booker ? contact?.phone ?? null : null,
    payments: (payments ?? []) as StayPaymentRow[], values,
  }
}

/** What Finish booking needs: the values and agreements to agree to, the payment details, whether they have an account */
export async function finishExtras(service: SupabaseClient, v: PrivateView): Promise<FinishExtras> {
  const [{ data: values }, firstRead] = await Promise.all([
    service.from('community_values').select('title, description').order('sort_order'),
    loadAgreements(),
  ])
  // The stay agreement filled in for this stay (the Community Agreements' version goes into it; the notes are cached)
  const agreements = firstRead.stay
    ? await loadAgreements(stayValues(v.stay, v.people, v.roomName, firstRead.community?.version ?? ''))
    : firstRead
  let hasAccount = false
  if (v.me.profile_id) {
    const { data } = await service.auth.admin.getUserById(v.me.profile_id)
    hasAccount = !!data.user?.email_confirmed_at && !data.user?.user_metadata?.placeholder
  }
  return {
    settings: STAY_SETTINGS ? { wise: STAY_SETTINGS.wise, agreements: STAY_SETTINGS.agreements } : null,
    agreements,
    values: (values ?? []).map(x => ({ title: x.title as string, description: (x.description as string | null) ?? null })),
    hasAccount,
    due: balanceDue(v.stay.total_amount, v.payments) ?? 0,
    waiting: v.payments.some(p => p.claimed_at && !p.checked_at),
  }
}

/** The booking's experience answer back into the two fields: "Yes: two months in Portugal" → yes + the note */
function experienceOf(x: string | undefined): Pick<BookValues, 'exchange' | 'exchangeNote'> {
  const t = (x ?? '').trim()
  if (!t) return { exchange: '', exchangeNote: '' }
  if (t === 'No') return { exchange: 'no', exchangeNote: '' }
  return { exchange: 'yes', exchangeNote: t.replace(/^Yes:?\s*/, '') }
}
