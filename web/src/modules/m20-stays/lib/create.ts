/**
 * Writing a new stay, server only (service role): the stay, everyone on it, the booker's phone, and the first log
 * line. The caller has already checked who is asking and parsed the input (lib/input.ts).
 */
import type { StayInput } from './input'
import { ensurePlaceholder, issueLink, logStay } from './server'
import type { Db } from '@/core/types/database'

export interface CreateStayOptions {
  enteredVia: 'link' | 'portal' | 'hand'
  createdBy: string | null
  /** The booker's profile when it's known now (signed in), or vouched for (an admin): placeholders are made */
  vouched: boolean
  bookerProfileId?: string | null
  source: { channel: string | null; by: string | null; note: string | null }
}

/** Returns the stay's id and reference, and the booker's private-link token (shown once, never stored) */
export async function createStay(service: Db, input: StayInput, opts: CreateStayOptions): Promise<{ id: string; ref: string; token: string }> {
  // Profiles: only for a signed-in booker, or when an admin vouches for every email
  const profiles: (string | null)[] = []
  for (const [i, p] of input.people.entries()) {
    if (i === 0 && opts.bookerProfileId) { profiles.push(opts.bookerProfileId); continue }
    if (opts.vouched && p.email && !p.isChild) {
      profiles.push((await ensurePlaceholder(service, { email: p.email, firstName: p.firstName, lastName: p.lastName })).id)
    } else profiles.push(null)
  }

  const { data: stay, error } = await service.from('stays').insert({
    ref: '', // the database writes it (private.new_stay_ref)
    booker_id: profiles[0],
    created_by: opts.createdBy,
    entered_via: opts.enteredVia,
    check_in: input.checkIn, check_out: input.checkOut,
    item_id: input.itemId, nothing_free: input.nothingFree, wish: input.wish,
    hours_per_week: input.hoursPerWeek, skills: input.skills, answers: input.answers,
    source_channel: opts.source.channel, source_by: opts.source.by, source_note: opts.source.note,
    stage: input.lead ? 'lead' : input.nothingFree && !input.itemId ? 'waiting_list' : 'new',
  }).select('id, ref').single()
  if (error || !stay) throw new Error(`Could not save the stay (${error?.message ?? 'no row'})`)

  const { data: people, error: pe } = await service.from('stay_people').insert(input.people.map((p, i) => ({
    stay_id: stay.id, profile_id: profiles[i], is_booker: i === 0,
    first_name: p.firstName, last_name: p.lastName || null, email: p.isChild ? null : p.email,
    is_child: p.isChild, age: p.age, sort_order: i,
    // A link the booker opened by being signed in, or that an admin made, counts as opened when it's theirs
    link_opened_at: i === 0 && opts.bookerProfileId ? new Date().toISOString() : null,
  }))).select('id, is_booker')
  if (pe || !people) {
    await service.from('stays').delete().eq('id', stay.id)
    throw new Error(`Could not save who's coming (${pe?.message ?? 'no rows'})`)
  }
  const booker = people.find(p => p.is_booker)!
  const token = await issueLink(service, booker.id)
  if (input.phone) await service.from('stay_contacts').insert({ person_id: booker.id, phone: input.phone })
  await logStay(service, stay.id, 'created', {
    by: opts.createdBy,
    body: opts.enteredVia === 'hand' ? 'Added by hand' : `${input.answers.apprentice ? 'Applied to the apprentice program' : opts.enteredVia === 'portal' ? 'Stay with us' : 'From the booking link'}${opts.enteredVia === 'portal' ? ', in the portal' : input.answers.apprentice ? ', from the booking link' : ''}`,
    data: { people: input.people.length, nothing_free: input.nothingFree },
  })
  return { id: stay.id, ref: stay.ref, token }
}
