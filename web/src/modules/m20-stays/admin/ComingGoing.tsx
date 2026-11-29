import Link from 'next/link'
import { Icon, Result, Tag } from '@/core/components/v4'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BOOKED } from '../lib/stages'
import { addDays, day, fullName, money, partyName, telLink, whatsappLink } from '../lib/show'
import { balanceDue, nights } from '../lib/deal'
import type { StayPersonRow, StayRow } from '../lib/types'
import type { StaysData } from './admin-server'
import type { LooseBooking } from './SheetViews'

/**
 * Bookings › Arriving & leaving (decision #125; was "Arrivals" for both lists): who comes and goes in the next seven
 * days, one row per stay, with what the team needs on the day, in Sonia's order of value: the date and arrival time,
 * the room, nights, what's still to pay, WhatsApp, and for a leaver whether the room is taken again that day. Diet
 * and allergies only when given. Only admins and the hospitality lead open it (requireStaysTeam), the people who read
 * phones in Contacts already.
 */

export interface DayRow {
  stayId: string
  name: string
  date: string
  /** Arrivals only: stay_contacts.arrival.time of the booker. Nothing asks for it yet, so it's empty today */
  time: string | null
  room: string | null
  nights: number | null
  /** Still to pay after the checked payments, only when more than 0 */
  due: string | null
  phone: string | null
  noWhatsapp: boolean
  /** Leavers only: someone else's stay or booking starts in the same room that day */
  turnover?: boolean
  food: { who: string | null; diet: string; allergies: string | null }[]
}

type Food = Record<string, { diet: string[]; diet_other: string | null; allergies: string | null }>

/** Phones and arrival details for the people on these stays (admins and the hospitality lead may read them) */
export async function loadDayContacts(supabase: SupabaseClient, personIds: string[]) {
  if (!personIds.length) return new Map<string, { phone: string | null; time: string | null }>()
  const { data } = await supabase.from('stay_contacts').select('person_id, phone, arrival').in('person_id', personIds)
  return new Map(((data ?? []) as { person_id: string; phone: string | null; arrival: Record<string, unknown> | null }[])
    .map(c => [c.person_id, { phone: c.phone, time: typeof c.arrival?.time === 'string' && c.arrival.time.trim() ? c.arrival.time.trim() : null }]))
}

export function dayRows({ data, today, peopleOf, roomName, food, contacts, loose }: {
  data: StaysData; today: string; peopleOf: Map<string, StayPersonRow[]>; roomName: Map<string, string>; food: Food
  contacts: Map<string, { phone: string | null; time: string | null }>; loose: LooseBooking[]
}): { arriving: DayRow[]; leaving: DayRow[]; people: { arriving: number; leaving: number } } {
  const end = addDays(today, 7)
  const booked = data.stays.filter(s => [...BOOKED, 'left'].includes(s.stage))
  const arriving = booked.filter(s => s.check_in && s.check_in >= today && s.check_in < end).sort((a, b) => a.check_in!.localeCompare(b.check_in!))
  const leaving = booked.filter(s => s.check_out && s.check_out >= today && s.check_out < end).sort((a, b) => a.check_out!.localeCompare(b.check_out!))
  const paysOf = new Map<string, StaysData['payments']>()
  for (const p of data.payments) paysOf.set(p.stay_id, [...(paysOf.get(p.stay_id) ?? []), p])

  // A room taken again the day a leaver goes: another booked stay, or a booking made in Rooms, starting that day
  const starts = new Map<string, string[]>()
  const starting = (item: string, date: string, stayId: string) => starts.set(`${item}|${date}`, [...(starts.get(`${item}|${date}`) ?? []), stayId])
  for (const s of data.stays) if (BOOKED.includes(s.stage) && s.item_id && s.check_in) starting(s.item_id, s.check_in, s.id)
  for (const b of loose) starting(b.item_id, b.starts_at.slice(0, 10), '')
  const takenAgain = (s: StayRow) => !!s.item_id && (starts.get(`${s.item_id}|${s.check_out}`) ?? []).some(id => id !== s.id)

  const row = (s: StayRow, date: string, leaver: boolean): DayRow => {
    const people = peopleOf.get(s.id) ?? []
    const booker = people.find(p => p.is_booker) ?? people[0]
    const due = ['confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site'].includes(s.stage) ? balanceDue(s.total_amount, paysOf.get(s.id) ?? []) : null
    return {
      stayId: s.id,
      name: partyName(people) || s.ref,
      date,
      time: !leaver && booker ? contacts.get(booker.id)?.time ?? null : null,
      room: s.item_id ? roomName.get(s.item_id) ?? null : null,
      nights: nights(s.check_in, s.check_out),
      due: due && due > 0 ? money(due, s.currency) : null,
      phone: (booker && contacts.get(booker.id)?.phone) || people.map(p => contacts.get(p.id)?.phone).find(Boolean) || null,
      noWhatsapp: s.answers?.no_whatsapp === true,
      turnover: leaver ? takenAgain(s) : undefined,
      food: people.flatMap(p => {
        const f = p.profile_id ? food[p.profile_id] : undefined
        const diet = f ? [...f.diet.filter(d => d !== 'none'), f.diet_other].filter(Boolean).join(', ') : ''
        if (!diet && !f?.allergies) return []
        const who = people.length > 1 ? p.first_name || fullName(p) || null : null
        return [{ who, diet: diet ? diet[0].toUpperCase() + diet.slice(1) : '', allergies: f?.allergies ?? null }]
      }),
    }
  }
  const count = (list: StayRow[]) => list.reduce((n, s) => n + (peopleOf.get(s.id)?.length ?? 0), 0)
  return {
    arriving: arriving.map(s => row(s, s.check_in!, false)),
    leaving: leaving.map(s => row(s, s.check_out!, true)),
    people: { arriving: count(arriving), leaving: count(leaving) },
  }
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const weekday = (d: string) => WEEKDAY[new Date(`${d}T00:00:00Z`).getUTCDay()]

function Row({ r, leaver, today }: { r: DayRow; leaver: boolean; today: string }) {
  const wa = r.noWhatsapp ? telLink(r.phone) : whatsappLink(r.phone)
  const when = r.date === today ? 'Today' : r.date === addDays(today, 1) ? 'Tomorrow' : weekday(r.date)
  return (
    <li className="cg-row">
      <span className="cg-day"><small>{when}</small><b>{day(r.date)}</b></span>
      <span className="cg-main">
        <Link className="cg-open no-min-height" href={`/admin/stays/${r.stayId}`}>{r.name}</Link>
        <small className="cg-meta">
          {r.time && <><b>Arrives {r.time}</b> · </>}
          {[r.room ?? 'No room', r.nights ? `${r.nights} ${r.nights === 1 ? 'night' : 'nights'}` : null].filter(Boolean).join(' · ')}
        </small>
        {(r.due || r.turnover !== undefined || r.food.length > 0) && (
          <span className="cg-tags">
            {r.due && <Result tone="attention" icon={null}>{r.due} {leaver ? 'still to pay' : 'to collect'}</Result>}
            {r.turnover === true && <Result tone="attention" icon="bed">Next guest the same day</Result>}
            {r.turnover === false && r.room && <Tag icon="bed">Free after</Tag>}
            {r.food.map((f, i) => (
              <span key={i} className="cg-food">
                {f.diet && <Tag icon="bowl">{f.who ? `${f.who}: ` : ''}{f.diet}</Tag>}
                {f.allergies && <Result tone="attention">{f.who && !f.diet ? `${f.who}: ` : ''}{f.allergies}</Result>}
              </span>
            ))}
          </span>
        )}
      </span>
      {wa && (
        <a className="v4-btn v4-btn--secondary v4-btn--sm cg-wa" href={wa} target={r.noWhatsapp ? undefined : '_blank'} rel="noopener">
          <Icon name={r.noWhatsapp ? 'phone' : 'chat'} size={14} /><span>{r.noWhatsapp ? 'Call' : 'WhatsApp'}</span>
        </a>
      )}
    </li>
  )
}

export function ComingGoing({ rows, ready, today }: { rows: ReturnType<typeof dayRows>; ready: boolean; today: string }) {
  const block = (title: string, list: DayRow[], n: number, leaver: boolean) => (
    <section className="sty-group">
      <h2 className="sty-h2">{title} <span className="sty-n">{n}</span></h2>
      {list.length === 0 ? <p className="sty-quiet">Nobody this week.</p> : (
        <ul className="cg-list">{list.map(r => <Row key={`${title}-${r.stayId}`} r={r} leaver={leaver} today={today} />)}</ul>
      )}
    </section>
  )
  return (
    <div className="sty-today">
      {!ready && <p className="sty-quiet"><Icon name="info" size={14} /> Diet and allergies show here once Edit profile asks for them.</p>}
      {block('Arriving this week', rows.arriving, rows.people.arriving, false)}
      {block('Leaving this week', rows.leaving, rows.people.leaving, true)}
    </div>
  )
}
