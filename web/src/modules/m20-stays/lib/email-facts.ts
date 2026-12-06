/**
 * What a stay's email says about the stay (the summary card, the subject's place and reference), read once per email
 * by `sendStayMessage`, server only. Two queries: the stay with its place and people (and the booker's phone, for the
 * team), and the community's places (to name a shared place as the guest chose it, "Female dorm, any bed"). Never
 * throws: what it can't read stays empty and the email says less.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { toStayPrices } from '@/modules/m15-bookings/lib/pricing'
import { stayPrice } from './work-trade'
import { chosenLabel } from '../book/kinds'
import { sourceLabel } from './show'
import type { Stage } from './stages'
import type { StayAnswers } from './types'

export interface StayFacts {
  ref: string | null
  checkIn: string | null
  checkOut: string | null
  nights: number
  /** As the guest chose it: "Glass house 1", "Female dorm, any bed"; null when nothing they wanted was free */
  place: string | null
  photo: string | null
  /** What they wished for when nothing was free */
  wish: string | null
  people: { first: string; full: string; child: boolean; age: number | null }[]
  booker: { first: string; full: string; phone: string | null } | null
  /** The guest ticked "I don't have WhatsApp" (the team calls or texts instead) */
  noWhatsapp: boolean
  hours: number | null
  skills: string[]
  source: string
  /** The team's price when they set one, otherwise the estimate from the place's rates */
  total: number | null
  totalIsQuote: boolean
  deposit: number | null
  currency: string
  holdUntil: string | null
  stage: Stage | null
  closedAs: 'declined' | 'cancelled' | null
}

export const NO_FACTS: StayFacts = {
  ref: null, checkIn: null, checkOut: null, nights: 0, place: null, photo: null, wish: null, people: [], booker: null,
  noWhatsapp: false, hours: null, skills: [], source: 'Not known', total: null, totalIsQuote: false, deposit: null,
  currency: 'USD', holdUntil: null, stage: null, closedAs: null,
}

type Row = Record<string, unknown>
const full = (p: Row) => [p.first_name, p.last_name].filter(Boolean).join(' ')

export async function loadStayFacts(service: SupabaseClient, stayId: string): Promise<StayFacts> {
  try {
    const { data: s } = await service.from('stays')
      .select('*, item:booking_items(name, photo_url, tags, capacity, stay_prices), stay_people(*, stay_contacts(phone))')
      .eq('id', stayId).maybeSingle()
    if (!s) return NO_FACTS
    const stay = s as Row
    const item = (stay.item ?? null) as Row | null
    const people = ((stay.stay_people ?? []) as Row[]).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
    const booker = people.find(p => p.is_booker) ?? people[0] ?? null
    const contact = booker ? [booker.stay_contacts].flat()[0] as Row | undefined : undefined
    const checkIn = (stay.check_in as string | null) ?? null, checkOut = (stay.check_out as string | null) ?? null
    const nights = checkIn && checkOut ? Math.max(0, Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000)) : 0

    let place: string | null = null
    let allRooms: { tags: string[]; prices: ReturnType<typeof toStayPrices> }[] = []
    if (item) {
      const { data: all } = await service.from('booking_items').select('name, tags, stay_prices').eq('category', 'accommodation').eq('is_active', true)
      allRooms = (all ?? []).map(x => ({ tags: (x.tags as string[] | null) ?? [], prices: toStayPrices(x.stay_prices) }))
      place = chosenLabel({ name: item.name as string, tags: (item.tags as string[] | null) ?? [], capacity: item.capacity as number | null },
        (all ?? []).map(x => ({ name: x.name as string, tags: (x.tags as string[] | null) ?? [] })))
    }

    const adults = people.filter(p => !p.is_child).length || 1
    const quote = stay.total_amount === null || stay.total_amount === undefined ? null : Number(stay.total_amount)
    // With 20+ hours a week: the dorm bed for the hours, food a day (lib/work-trade.ts), as the guest's page says
    // The team's type: an apprentice they approved pays the apprentice price (lib/work-trade.ts)
    const { data: staff } = quote === null && item ? await service.from('stay_staff').select('guest_type').eq('stay_id', stayId).maybeSingle() : { data: null }
    const est = quote === null && item
      ? stayPrice({ tags: (item.tags as string[] | null) ?? [], prices: toStayPrices(item.stay_prices) }, allRooms, adults, checkIn, checkOut, (stay.hours_per_week as number | null) ?? 0, { guestType: (staff?.guest_type as string | null | undefined) ?? null })
      : null
    const answers = (stay.answers ?? {}) as StayAnswers & { no_whatsapp?: boolean }

    return {
      ref: (stay.ref as string) ?? null, checkIn, checkOut, nights, place, photo: (item?.photo_url as string | null) ?? null,
      wish: (stay.wish as string | null) ?? null,
      people: people.map(p => ({ first: p.first_name as string, full: full(p), child: !!p.is_child, age: (p.age as number | null) ?? null })),
      booker: booker ? { first: booker.first_name as string, full: full(booker), phone: (contact?.phone as string | null) ?? null } : null,
      noWhatsapp: answers.no_whatsapp === true,
      hours: (stay.hours_per_week as number | null) ?? null, skills: (stay.skills as string[] | null) ?? [],
      source: sourceLabel(stay.source_channel as string | null, stay.source_note as string | null, null, answers.heard_from),
      total: quote ?? (est ? Math.round(est.total) : null), totalIsQuote: quote !== null,
      deposit: stay.deposit_amount === null || stay.deposit_amount === undefined ? null : Number(stay.deposit_amount),
      currency: (stay.currency as string) || 'USD', holdUntil: (stay.hold_until as string | null) ?? null,
      stage: (stay.stage as Stage) ?? null, closedAs: (stay.closed_as as StayFacts['closedAs']) ?? null,
    }
  } catch {
    return NO_FACTS
  }
}
