import { notFound, redirect } from 'next/navigation'
import { photoLinks } from '../lib/photo'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/core/lib/supabase/server'
import { STAYS_ON } from '../lib/config'
import { stayAccess } from '../lib/server'
import type { StayAccess, StayEventRow, StayPaymentRow, StayPersonRow, StayRow } from '../lib/types'
import type { Unmatched } from './UnmatchedMoney'

export interface StaffRow { stay_id: string; next_step: string | null; next_step_on: string | null; guest_type?: string | null; role?: string | null }
export interface RoomRow { id: string; name: string; tags?: string[]; is_active?: boolean; photo_url?: string | null; stay_prices?: unknown }
export interface ProfileLite { id: string; username: string | null; approved: boolean }

export interface StaysData {
  stays: StayRow[]
  people: StayPersonRow[]
  staff: StaffRow[]
  payments: StayPaymentRow[]
  rooms: RoomRow[]
  profiles: ProfileLite[]
  /** What Wise says came in that names no stay (step 7), waiting for an admin */
  unmatched: Unmatched[]
  /** Bookers' photos from the booking: person id → a signed link (an hour) */
  photos?: Record<string, string>
}

/**
 * Admin › Stays: the module must be on, the person signed in, and an admin or the hospitality lead.
 * Anyone else signed in sees one line saying who the page is for (decision #79), never someone's data.
 */
export async function requireStaysTeam(): Promise<{ supabase: SupabaseClient; userId: string; access: StayAccess } | { locked: true }> {
  if (!STAYS_ON) notFound()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login?next=/admin/stays')
  const access = await stayAccess(supabase, user.id)
  if (!access.host) return { locked: true }
  return { supabase, userId: user.id, access }
}

/** Every stay the team can see, with the people, next steps, payments and rooms (the database decides what's readable) */
export async function loadStays(supabase: SupabaseClient): Promise<StaysData> {
  const [stays, people, staff, payments, rooms, unmatched] = await Promise.all([
    supabase.from('stays').select('*').order('created_at', { ascending: false }).limit(2000),
    supabase.from('stay_people').select('id, stay_id, profile_id, is_booker, first_name, last_name, email, is_child, age, link_sent_at, link_opened_at, sort_order').order('sort_order'),
    supabase.from('stay_staff').select('stay_id, next_step, next_step_on, guest_type, role'),
    supabase.from('stay_payments').select('*').order('created_at'),
    supabase.from('booking_items').select('id, name, tags, is_active, stay_prices').eq('category', 'accommodation').order('name'),
    supabase.from('stay_incoming_payments').select('id, received_at, created_at, amount, currency, sender, reference').is('stay_id', null).is('set_aside_at', null).order('created_at').limit(50),
  ])
  const ids = [...new Set((people.data ?? []).map(p => p.profile_id).filter(Boolean))] as string[]
  const [{ data: profiles }, photos] = await Promise.all([
    ids.length ? supabase.from('user_profiles').select('id, username, approved').in('id', ids) : Promise.resolve({ data: [] as ProfileLite[] }),
    // Bookers' photos from the booking (only the people who sent one; signed links)
    photoLinks(supabase, (people.data ?? []).filter(p => p.is_booker).map(p => p.id)),
  ])
  return {
    photos,
    stays: (stays.data ?? []) as StayRow[],
    people: (people.data ?? []) as StayPersonRow[],
    staff: (staff.data ?? []) as StaffRow[],
    payments: (payments.data ?? []) as StayPaymentRow[],
    rooms: (rooms.data ?? []) as RoomRow[],
    profiles: (profiles ?? []) as ProfileLite[],
    unmatched: (unmatched.data ?? []) as Unmatched[],
  }
}

/** One stay with everything the team may read about it: contacts, the log, other stays by the same person */
export async function loadStay(supabase: SupabaseClient, id: string) {
  const { data: stay } = await supabase.from('stays').select('*').eq('id', id).maybeSingle()
  if (!stay) return null
  const [people, staff, payments, events, rooms] = await Promise.all([
    supabase.from('stay_people').select('id, stay_id, profile_id, is_booker, first_name, last_name, email, is_child, age, link_sent_at, link_opened_at, sort_order').eq('stay_id', id).order('sort_order'),
    supabase.from('stay_staff').select('stay_id, next_step, next_step_on').eq('stay_id', id).maybeSingle(),
    supabase.from('stay_payments').select('*').eq('stay_id', id).order('created_at'),
    supabase.from('stay_events').select('*').eq('stay_id', id).order('at', { ascending: false }).limit(200),
    // The place's photo and prices too, for the stay page's Accommodation section
    supabase.from('booking_items').select('id, name, photo_url, stay_prices, tags').eq('category', 'accommodation').order('name'),
  ])
  const personIds = (people.data ?? []).map(p => p.id)
  const photos = await photoLinks(supabase, personIds)
  const { data: contacts } = personIds.length
    ? await supabase.from('stay_contacts').select('person_id, phone, arrival, media').in('person_id', personIds)
    : { data: [] }
  // Only admins and the general manager get rows back
  const { data: emergency } = personIds.length
    ? await supabase.from('stay_emergency').select('person_id, name, phone, relation').in('person_id', personIds)
    : { data: [] }

  // Stayed before: other stays of anyone on this one
  const profileIds = (people.data ?? []).map(p => p.profile_id).filter(Boolean) as string[]
  const { data: before } = profileIds.length
    ? await supabase.from('stay_people').select('stay_id, profile_id').in('profile_id', profileIds).neq('stay_id', id)
    : { data: [] }
  const beforeIds = [...new Set((before ?? []).map(b => b.stay_id))]
  const { data: otherStays } = beforeIds.length
    ? await supabase.from('stays').select('id, ref, check_in, check_out, stage').in('id', beforeIds).order('check_in', { ascending: false })
    : { data: [] }
  const { data: profiles } = profileIds.length
    ? await supabase.from('user_profiles').select('id, username, approved').in('id', profileIds)
    : { data: [] }
  // Who wrote each log line
  const authorIds = [...new Set((events.data ?? []).map(e => e.by).concat(stay.decided_by).filter(Boolean))] as string[]
  const { data: authors } = authorIds.length
    ? await supabase.from('user_profiles').select('id, first_name, username').in('id', authorIds)
    : { data: [] }
  // Another open request for the same room and nights
  const { data: sameRoom } = stay.item_id && stay.check_in && stay.check_out
    ? await supabase.from('stays').select('id, ref, item_id, check_in, check_out, stage').eq('item_id', stay.item_id)
        .lt('check_in', stay.check_out).gt('check_out', stay.check_in).neq('id', id)
    : { data: [] }
  // Room bookings that already hold this room on some of these nights (not the stay's own): Confirm would be refused
  // by the calendar (bookings_no_overlap), so the page says so before Confirm (a live test)
  const { data: holding } = stay.item_id && stay.check_in && stay.check_out
    ? await supabase.from('bookings').select('id').eq('item_id', stay.item_id).in('status', ['pending', 'confirmed'])
        .lt('starts_at', `${stay.check_out}T00:00:00Z`).gt('ends_at', `${stay.check_in}T00:00:00Z`)
    : { data: [] }
  const takenIds = (holding ?? []).map(b => b.id as string).filter(b => b !== stay.booking_id)
  const { data: takenBy } = takenIds.length
    ? await supabase.from('stays').select('ref').in('booking_id', takenIds).neq('id', id)
    : { data: [] }

  return {
    /** The room is booked by someone else on some of these nights: the stays that hold it (empty refs: a booking made in Bookings) */
    bedTaken: takenIds.length ? { refs: [...new Set((takenBy ?? []).map(t => t.ref as string))] } : null,
    stay: stay as StayRow,
    people: (people.data ?? []) as StayPersonRow[],
    staff: (staff.data ?? null) as StaffRow | null,
    payments: (payments.data ?? []) as StayPaymentRow[],
    events: (events.data ?? []) as StayEventRow[],
    rooms: (rooms.data ?? []) as RoomRow[],
    contacts: (contacts ?? []) as { person_id: string; phone: string | null; arrival: Record<string, unknown>; media: Record<string, unknown> }[],
    emergency: (emergency ?? []) as { person_id: string; name: string | null; phone: string | null; relation: string | null }[],
    otherStays: (otherStays ?? []) as Pick<StayRow, 'id' | 'ref' | 'check_in' | 'check_out' | 'stage'>[],
    profiles: (profiles ?? []) as ProfileLite[],
    authors: Object.fromEntries((authors ?? []).map(a => [a.id, a.first_name || a.username || 'Someone'])) as Record<string, string>,
    sameRoom: (sameRoom ?? []) as Pick<StayRow, 'id' | 'ref' | 'item_id' | 'check_in' | 'check_out' | 'stage'>[],
    /** Photos from the booking: person id → a signed link (an hour) */
    photos,
  }
}
export type StayDetail = NonNullable<Awaited<ReturnType<typeof loadStay>>>

/** Diet and allergies for the kitchen's list, from the profile (step 2's user_food). Empty until that table exists */
export async function loadFood(supabase: SupabaseClient, profileIds: string[]): Promise<{ ready: boolean; food: Record<string, { diet: string[]; diet_other: string | null; allergies: string | null }> }> {
  if (!profileIds.length) return { ready: true, food: {} }
  const { data, error } = await supabase.from('user_food').select('user_id, diet, diet_other, allergies').in('user_id', profileIds)
  if (error) return { ready: false, food: {} }
  return { ready: true, food: Object.fromEntries((data ?? []).map(f => [f.user_id, { diet: f.diet ?? [], diet_other: f.diet_other ?? null, allergies: f.allergies ?? null }])) }
}
