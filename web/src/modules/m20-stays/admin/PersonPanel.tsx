'use client'

/**
 * One person in a side panel, without leaving the table (Sonia, 28 Nov: "the database should also look much nicer like
 * airtable"). **Open stay page** first, then the stay's answers "intuitively divided by the sections", in the stay
 * page's order and names (About them · Contact · Accommodation · Work-trade · Deal and payment · Next step), compact;
 * then every action, where they are (the team's word over the bookings) and the log. The stay is read from
 * `/api/stays/admin/<id>` when the panel opens; until then (or if that fails) the row's short facts show. Opened from
 * a Contacts row, an Applications to review card or a Calendar bar. On a phone it fills the screen.
 */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Icon, Result } from '@/core/components/v4'
import { createClient } from '@/core/lib/supabase/client'
import { dates, day, dayAt, fullName, money, sourceLabel, telLink, whatsappLink } from '../lib/show'
import { balanceDue, nights } from '../lib/deal'
import { STAGE_LABEL } from '../lib/stages'
import type { StayDetail } from './admin-server'
import type { ContactRow } from './contacts-server'
import { Row, type Ctx } from './ContactsTable'
import { StatusPill } from './StatusPill'
import '../panel.css'

import { PRESENCE, PresenceBadge } from './PresenceBadge'
import { EVENT_LABEL } from '../lib/event-words'
import { foodPerDay, workTradeOf } from '../lib/work-trade'
import { COL_LABEL, cell, type Col } from './SheetTable'
import { rowStatus } from './status-ui'

const DAILY: Record<string, string> = { no: 'No', part_time: 'Yes, part-time', full_time: 'Yes, full-time' }
const EVENT = EVENT_LABEL

export function PersonPanel({ r, ctx, stayId, onClose }: { r: ContactRow; ctx: Ctx; stayId?: string; onClose: () => void }) {
  const s = r.stay
  const openId = stayId ?? s?.id
  // The whole stay, as its page reads it; null while loading, false if it couldn't be read (the row's facts show)
  const [d, setD] = useState<StayDetail | null | false>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => {
    if (!openId) return
    let live = true
    fetch(`/api/stays/admin/${openId}`, { cache: 'no-store' })
      .then(async (res): Promise<StayDetail | false> => (res.ok ? await res.json() as StayDetail : false))
      .then(x => { if (live) setD(x) }, () => { if (live) setD(false) })
    return () => { live = false }
  }, [openId])
  const log = d ? d.events.slice(0, 10) : null

  return (
    <div className="pp" role="dialog" aria-modal="true" aria-label={r.name}>
      <button type="button" className="pp-scrim" aria-label="Close" onClick={onClose} />
      <aside className="pp-sheet">
        <header className="pp-head">
          {r.avatar ? <img src={r.avatar} alt="" /> : <i aria-hidden="true">{(r.name[0] ?? '?').toUpperCase()}</i>}
          <span className="pp-who"><b>{r.name}</b><span className="pp-tags"><StatusPill status={rowStatus(r)} missing={s?.missing} /><PresenceBadge p={r.presence} /></span></span>
          <button type="button" className="pp-x" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        </header>
        {openId && (
          <div className="pp-open">
            <Link className="v4-btn v4-btn--primary v4-btn--sm" href={`/admin/stays/${openId}`}><span>Open stay page</span><Icon name="right" size={14} /></Link>
          </div>
        )}
        <div className="pp-body">
          {s && d ? <StaySections d={d} r={r} /> : s && <Facts r={r} />}
          {!s && <p className="sty-quiet">{r.email ?? 'No email'}{r.phone ? ` · ${r.phone}` : ''}. No stay yet.</p>}

          <section className="pp-sec"><h3>Actions</h3><Row r={r} ctx={ctx} actionsOnly /></section>
          {r.profileId && (ctx.access.admin || ctx.access.host) && <Presence r={r} />}

          {openId && (
            <section className="pp-sec">
              <h3>Log</h3>
              {log === null ? <p className="sty-quiet">{d === false ? 'Open the stay page for the log.' : 'Loading…'}</p> : log.length === 0 ? <p className="sty-quiet">Nothing logged yet.</p> : (
                <ol className="pp-log">
                  {log.map(e => (
                    <li key={e.id}><small>{new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {EVENT[e.kind] ?? e.kind}</small>{e.body && <span>{e.body}</span>}</li>
                  ))}
                </ol>
              )}
              {d && log && d.events.length > log.length && <Link className="pp-more" href={`/admin/stays/${openId}`}>All {d.events.length} on the stay page</Link>}
            </section>
          )}
        </div>
      </aside>
    </div>
  )
}

/**
 * Every field of the row, grouped (Sonia, 28 Nov: "the table view doesn't show all fields when the side panel opens
 * up - some fields are not readable at all"): the stay, work-trade and money, contact. A value nobody recorded says so.
 */
function Facts({ r }: { r: ContactRow }) {
  const s = r.stay!, x = r.sheet
  const v = (c: Col) => cell(r, c) || null
  const unknown = <span className="pp-unknown">not recorded</span>
  const row = (label: string, value: React.ReactNode) => <><dt>{label}</dt><dd>{value ?? <span className="sty-quiet">–</span>}</dd></>
  const usd = (n: number | null | undefined) => (n === null || n === undefined ? null : money(n, s.currency))
  return (
    <>
      <dl className="pp-facts">
        {row('Code', s.ref)}
        {row('Arrival', s.checkIn ? day(s.checkIn) : 'No dates yet')}
        {row('Departure', s.checkOut ? day(s.checkOut) : null)}
        {row('Nights', x?.nights ?? null)}
        {row('Room', <>{s.room ?? (s.nothingFree ? 'Nothing available (Waitlist)' : 'No room yet')}{x?.roomType && s.room !== x.roomType ? <span className="sty-quiet"> · {x.roomType}</span> : null}{s.people > 1 ? ` · ${s.people} people` : ''}</>)}
        {row('Type', x ? <>{x.guestTypeLabel}{x.guestTypeSet ? '' : <span className="sty-quiet"> · worked out from nights and hours</span>}</> : null)}
        {x?.gender && row('Gender', x.gender)}
        {r.nextStep && row('Next step', <>{r.nextStep}{r.nextStepOn ? ` · ${day(r.nextStepOn)}` : ''}</>)}
      </dl>
      <h3 className="pp-sub">Work-trade and money</h3>
      <dl className="pp-facts">
        {row(COL_LABEL.hours, x?.hours ? `${x.hours}` : unknown)}
        {row('Bed and food', x?.covered ? `Their hours pay for a dorm bed · food ${usd(x.food) ?? `${usd(foodPerDay())} a day`}${x.owedNote === 'difference + food' ? ' · this place costs the difference' : ''}` : x?.hours ? 'Pays for the room' : null)}
        {row(COL_LABEL.total, s.total !== null ? usd(s.total) : x?.noAmount ? unknown : 'Set when an admin approves')}
        {row(COL_LABEL.paid, x?.noAmount ? unknown : usd(x?.paid))}
        {row(COL_LABEL.toBePaid, x?.noAmount ? unknown : x?.toBePaid !== null && x?.toBePaid !== undefined ? <>{usd(x.toBePaid)}{x.owedNote ? <span className="sty-quiet"> · {x.owedNote}</span> : null}</> : null)}
        {r.money && row('Money', <Result tone={r.money.tone} icon={r.money.tone === 'neutral' ? null : undefined}>{r.money.label}</Result>)}
        {row(COL_LABEL.payMethod, v('payMethod'))}
      </dl>
      <h3 className="pp-sub">Contact</h3>
      <dl className="pp-facts">
        {row(COL_LABEL.email, r.email)}
        {row(COL_LABEL.phone, r.phone ? <>{r.phone}{r.noWhatsapp ? <span className="sty-quiet"> · no WhatsApp</span> : null}</> : null)}
        {row(COL_LABEL.source, r.cameFrom)}
        {r.lastTouch && row('Last touch', `${r.lastTouch.what} · ${day(r.lastTouch.at.slice(0, 10))}`)}
      </dl>
    </>
  )
}

/** Where they are, by the team's word: from the bookings (no override), on site, away, or a test account; with a note */
function Presence({ r }: { r: ContactRow }) {
  const router = useRouter()
  const [pick, setPick] = useState<'' | 'on_site' | 'away' | 'test'>(r.presence?.kind ?? '')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const changed = pick !== (r.presence?.kind ?? '')
  async function save() {
    setBusy(true); setMsg('')
    const { error } = await createClient().rpc('set_presence', { p_profile: r.profileId, p_presence: pick || null, p_note: note.trim() || null })
    setBusy(false)
    if (error) return setMsg(error.message)
    setNote(''); setMsg('Saved'); router.refresh()
  }
  return (
    <section className="pp-sec">
      <h3>Where they are</h3>
      {r.presence && <p className="sty-quiet">{PRESENCE[r.presence.kind]}: {r.presence.note}</p>}
      <div className="ct-choices" role="radiogroup" aria-label="Where they are">
        {([['', 'From bookings'], ['on_site', 'On site'], ['away', 'Away'], ['test', 'Test account']] as const).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={pick === k} className={`ct-chip${pick === k ? ' on' : ''}`} onClick={() => setPick(k)}>{label}</button>
        ))}
      </div>
      {changed && (
        <div className="ct-line">
          <input className="v4-input" value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder={pick ? 'Why, in a few words (required)' : 'Why (optional)'} aria-label="Why" />
          <button type="button" className="ct-chip ct-chip--go" disabled={busy || (!!pick && !note.trim())} onClick={() => void save()}>Save</button>
        </div>
      )}
      {msg && <p className={msg === 'Saved' ? 'sty-quiet' : 'ct-error'} role="status">{msg}</p>}
      <p className="sty-quiet">Test accounts are left out of every list and count; the change is logged.</p>
    </section>
  )
}

/** The stay page's sections, compact: a heading and a short list each (the stay page has the long forms and buttons) */
function StaySections({ d, r }: { d: StayDetail; r: ContactRow }) {
  const { stay } = d
  const a = stay.answers ?? {}
  const booker = d.people.find(p => p.is_booker) ?? d.people[0]
  const phone = booker ? d.contacts.find(c => c.person_id === booker.id)?.phone ?? null : null
  const noWa = a.no_whatsapp === true
  const prof = booker ? d.profiles.find(x => x.id === booker.profile_id) : undefined
  const room = d.rooms.find(x => x.id === stay.item_id)?.name
  const n = nights(stay.check_in, stay.check_out)
  const due = balanceDue(stay.total_amount, d.payments)
  const toCheck = d.payments.filter(p => !p.checked_at && (p.claimed_at || p.wise_seen)).length
  const wt = workTradeOf(stay.hours_per_week, n)
  const quiet = (t: string) => <span className="sty-quiet">{t}</span>
  return (
    <>
      <Sec icon="user" title="About them">
        <dt>Doing in life</dt><dd>{a.about || quiet('Not said')}</dd>
        <dt>What brings them</dt><dd>{a.what_brings_you || quiet('Not said')}</dd>
        <dt>Heard from</dt><dd>{sourceLabel(stay.source_channel, stay.source_note, null, a.heard_from)}</dd>
        {d.otherStays.length > 0 && <><dt>Stayed before</dt><dd>{d.otherStays.map(o => `${dates(o.check_in, o.check_out)} (${STAGE_LABEL[o.stage]})`).join(', ')}</dd></>}
      </Sec>
      <Sec icon="chat" title="Contact">
        <dt>Email</dt><dd>{booker?.email ? <a href={`mailto:${booker.email}`}>{booker.email}</a> : quiet('No email')}</dd>
        <dt>{noWa ? 'Phone' : 'WhatsApp'}</dt><dd>{phone ? <a href={(noWa ? telLink(phone) : whatsappLink(phone)) ?? undefined} target={noWa ? undefined : '_blank'} rel="noopener">{phone}</a> : quiet('No number')}{noWa && phone ? quiet(' · no WhatsApp') : null}</dd>
        <dt>Account</dt><dd>{prof ? (prof.approved ? 'Has an account' : 'Placeholder profile') : 'No account yet'}</dd>
        {booker && <><dt>Private link</dt><dd>{booker.link_opened_at ? `Opened ${dayAt(booker.link_opened_at)}` : booker.link_sent_at ? 'Sent, not opened yet' : 'Not sent'}</dd></>}
      </Sec>
      <Sec icon="bed" title="Accommodation">
        <dt>Room</dt><dd>{room ?? (stay.nothing_free ? 'Nothing they wanted was available' : 'No room yet')}{room && r.sheet?.roomType && r.sheet.roomType !== room ? quiet(` · ${r.sheet.roomType}`) : null}{stay.wish ? quiet(` · they'd like: ${stay.wish}`) : null}</dd>
        <dt>Dates</dt><dd>{dates(stay.check_in, stay.check_out)}{n ? ` · ${n} nights` : ''}</dd>
        <dt>Who&apos;s coming</dt><dd>{d.people.map(p => `${fullName(p)}${p.is_child ? ` (${p.age})` : ''}`).join(', ')}</dd>
        {stay.hold_until && stay.stage === 'confirmed' && <><dt>Held until</dt><dd>{dayAt(stay.hold_until)}</dd></>}
      </Sec>
      <Sec icon="handshake" title="Work-trade">
        {r.sheet && <><dt>Type</dt><dd>{r.sheet.guestTypeLabel}{r.sheet.guestTypeSet ? null : quiet(' · worked out from nights and hours')}</dd></>}
        {stay.hours_per_week ? <>
          <dt>Hours a week</dt><dd>{stay.hours_per_week}</dd>
          <dt>Bed and food</dt><dd>{wt.covered ? <>Their hours pay for a dorm bed · food {money(wt.perDay, stay.currency)} a day{wt.food !== null ? ` (${money(wt.food, stay.currency)})` : ''}{r.sheet?.owedNote === 'difference + food' ? quiet(' · this place costs the difference') : null}</> : `Pays for the room (${wt.fromHours}+ hours a week cover a dorm bed)`}</dd>
          <dt>Would help with</dt><dd>{stay.skills.length ? stay.skills.join(', ') : quiet('Not said')}</dd>
          {a.daily_work && <><dt>Own daily work</dt><dd>{DAILY[String(a.daily_work)] ?? String(a.daily_work)}</dd></>}
          {a.exchange_experience && <><dt>Done it before</dt><dd>{a.exchange_experience}</dd></>}
        </> : <><dt>Hours a week</dt><dd>{stay.entered_via === 'hand' ? <span className="pp-unknown">not asked</span> : quiet('No work-trade this stay')}</dd></>}
      </Sec>
      <Sec icon="briefcase" title="Deal and payment">
        {stay.total_amount === null ? <>
          <dt>Total</dt><dd>{r.sheet?.noAmount ? <span className="pp-unknown">not recorded</span> : quiet('Set when an admin approves')}</dd>
          {r.sheet?.owedNote && r.sheet.toBePaid !== null && <><dt>Still to pay</dt><dd>{money(r.sheet.toBePaid, stay.currency)}{quiet(` · ${r.sheet.owedNote}`)}</dd></>}
        </> : <>
          <dt>Total</dt><dd>{money(stay.total_amount, stay.currency)}{stay.deposit_amount !== null ? quiet(` · deposit ${money(stay.deposit_amount, stay.currency)}`) : null}</dd>
          <dt>Still to pay</dt><dd>{due ? money(due, stay.currency) : <Result tone="good">Paid</Result>}{toCheck ? <> <Result tone="attention">{toCheck} to check</Result></> : null}</dd>
          {stay.deal_note && <><dt>Note</dt><dd>{stay.deal_note}</dd></>}
          <dt>Agreements</dt><dd>{stay.agreed_at ? `Agreed ${dayAt(stay.agreed_at)}` : quiet('Not yet')}</dd>
        </>}
      </Sec>
      <Sec icon="clock" title="Next step">
        <dt>What</dt><dd>{d.staff?.next_step ? <>{d.staff.next_step}{d.staff.next_step_on ? ` · by ${day(d.staff.next_step_on)}` : ''}</> : quiet('None set')}</dd>
      </Sec>
    </>
  )
}

function Sec({ icon, title, children }: { icon: 'user' | 'chat' | 'bed' | 'handshake' | 'briefcase' | 'clock'; title: string; children: React.ReactNode }) {
  return (
    <section className="pp-sec pp-sec--facts">
      <h3><Icon name={icon} size={14} /> {title}</h3>
      <dl className="pp-dl">{children}</dl>
    </section>
  )
}
