'use client'

/**
 * One person in a side panel, without leaving the table (Sonia, 28 Nov: "the database should also look much nicer like
 * airtable"). **Open stay page** first, then the stay's answers "intuitively divided by the sections", in the stay
 * page's order and names (About them · Contact · Accommodation · Work-trade · Deal and payment · Next step, with every
 * action there, so an application is decided without leaving People), compact; then where they are (the team's word
 * over the bookings) and the log. A room clash (another request on the same nights) shows on top. The stay is read from
 * `/api/stays/admin/<id>` when the panel opens; until then (or if that fails) the row's short facts show. Opened from
 * a Contacts row, an Applications to review card or a Calendar bar. On a phone it fills the screen.
 */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Fragment, useEffect, useState } from 'react'
import { Icon, Result } from '@/core/components/v4'
import { createClient } from '@/core/lib/supabase/client'
import { linkStatus } from './link-status'
import { COMMUNITY_TZ, dates, dayAt, dayY, fullName, money, sourceLabel, telLink, todayKey, waHello, whatsappLink } from '../lib/show'
import { showPhone } from '../book/PhoneField'
import { nights } from '../lib/deal'
import { moneyElsewhere, stayMoney, type StayMoney } from '../lib/money'
import { clashLine, clashesWith, type Clash } from '../lib/clash'
import { stayEstimate } from './estimate'
import { STAGE_LABEL } from '../lib/stages'
import type { StayDetail } from './admin-server'
import type { ContactRow } from './contacts-server'
import { Row, type Ctx } from './ContactsTable'
import { StatusPill } from './StatusPill'
import '../panel.css'

import { PRESENCE, PresenceBadge } from './PresenceBadge'
import { EVENT_LABEL, eventBody } from '../lib/event-words'
import { apprenticePerMonth, foodPerDay, isApprentice, workTradeLength, workTradeOf } from '../lib/work-trade'
import { COL_LABEL, cell, type Col } from './SheetTable'
import { NO_WORK_TRADE, rowStatus } from './status-ui'
import { fmtDate } from '@/core/lib/format'

const DAILY: Record<string, string> = { no: 'No', part_time: 'Yes, part-time', full_time: 'Yes, full-time' }
const EVENT = EVENT_LABEL

export function PersonPanel({ r, ctx, stayId, decide = false, onClose }: { r: ContactRow; ctx: Ctx; stayId?: string; decide?: boolean; onClose: () => void }) {
  const s = r.stay
  const openId = stayId ?? s?.id
  // The whole stay, as its page reads it; null while loading, false if it couldn't be read (the row's facts show)
  const [d, setD] = useState<StayDetail | null | false>(null)
  // Bumped after an action here (Check payment, Approve…), so the panel reads the stay again: the money and the log
  // followed only a reload before (re-test 29 Nov: "Deposit paid" but "Still to pay $390 · 1 to check")
  const [seen, setSeen] = useState(0)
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
  }, [openId, seen])
  // Opened to decide: once the stay has loaded (the sections move), bring Approve and Decline into view
  const loaded = d !== null
  useEffect(() => {
    if (!decide || !loaded) return
    const el = document.querySelector('.pp-sheet .ct-decide')
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [decide, loaded, openId])
  const log = d ? d.events.slice(0, 10) : null
  const actions = s ? <Row r={r} ctx={ctx} actionsOnly onDone={() => setSeen(n => n + 1)} /> : null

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
          {/* A room another request or stay wants on the same nights: before anything is decided */}
          {s && <PanelClash d={d || null} rowClash={s.clash} />}
          {/* The stay page's sections, in its order: About them · Contact · Accommodation · Work-trade · Deal and
              payment · Next step (with the actions) · then Where they are and the Log */}
          {s && d ? <StaySections d={d} r={r} me={ctx.access.me} actions={actions} canEditDates={ctx.access.admin} onDone={() => setSeen(n => n + 1)} /> : s ? <Facts r={r} loading={d === null} actions={actions} /> : (
            <Sec icon="chat" title="Contact">
              <dt>Email</dt><dd>{r.email ?? <span className="sty-quiet">No email</span>}</dd>
              <dt>Phone</dt><dd>{(r.phone && showPhone(r.phone)) || <span className="sty-quiet">No number</span>}</dd>
              <dt>Stay</dt><dd><span className="sty-quiet">No stay yet</span></dd>
            </Sec>
          )}
          {r.profileId && (ctx.access.admin || ctx.access.host) && <Presence r={r} />}

          {openId && (
            <section className="pp-sec">
              <h3><Icon name="list" size={14} /> Log</h3>
              {log === null ? <p className="sty-quiet">{d === false ? 'Open the stay page for the log.' : 'Loading…'}</p> : log.length === 0 ? <p className="sty-quiet">Nothing logged yet.</p> : (
                <ol className="pp-log">
                  {log.map(e => (
                    <li key={e.id}><small>{logWhen(e.at)} · {EVENT[e.kind] ?? e.kind}</small>{e.body && <span>{eventBody(e.body)}</span>}</li>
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

/** "8 Mar, 14:05", with the year when it isn't this year ("8 Mar 2025, 14:05"), in the community's time zone like the
 *  stay page's Log (the browser's own zone showed 13:00 here for what the stay page showed as 06:00: live check, 4 Dec) */
function logWhen(iso: string): string {
  return fmtDate(iso, 'dayTime', { timeZone: COMMUNITY_TZ, yearIfOther: true })
}

/** Another stay wants this place on some of the same nights (lib/clash.ts, the stay page's rule): "Already booked 30 Nov –
 *  4 Dec by STAY-1007" / "Also wanted by …"; with `taken`, a room booking holds it too (admin-server.ts › bedTaken:
 *  bookings made in Bookings, which the stays don't cover), so Approve would be refused */
export function ClashLine({ clash, taken }: { clash: Clash[]; taken?: string[] | null }) {
  const line = clashLine(clash, dates)
  return (
    <p className="pp-clash" role="note"><Icon name="alert" size={14} />
      <span>{line ? <>{line}{clash.some(c => c.holds) ? ': Approve would be refused.' : ': only one can be approved.'} </> : null}
        {taken && !clash.some(c => c.holds) ? <>Room already booked on some of these nights{taken.length ? ` (${taken.join(', ')})` : ' (in Bookings)'}: Approve would be refused.</> : null}</span>
    </p>
  )
}

/** The panel's clash line: the stay page's check once the stay has loaded, the row's until then; not on a closed stay */
function PanelClash({ d, rowClash }: { d: StayDetail | null; rowClash?: Clash[] }) {
  const closed = d && ['left', 'not_coming'].includes(d.stay.stage)
  const clash = d ? clashesWith(d.stay, d.sameRoom) : rowClash ?? []
  const taken = d && !closed && ['lead', 'new', 'talking', 'call_booked', 'waiting_list'].includes(d.stay.stage) ? d.bedTaken?.refs ?? null : null
  if (closed || (!clash.length && !taken)) return null
  return <ClashLine clash={clash} taken={taken} />
}

/**
 * The row's facts in the same sections, while the stay loads (or if it couldn't be read): every field of the row
 * (Sonia, 28 Nov: "the table view doesn't show all fields when the side panel opens up"). A value nobody recorded says so.
 */
function Facts({ r, loading, actions }: { r: ContactRow; loading: boolean; actions: React.ReactNode }) {
  const s = r.stay!, x = r.sheet
  const v = (c: Col) => cell(r, c) || null
  const unknown = <span className="pp-unknown">not recorded</span>
  const quiet = (t: string) => <span className="sty-quiet">{t}</span>
  const row = (label: string, value: React.ReactNode) => <><dt>{label}</dt><dd>{value ?? quiet('–')}</dd></>
  const usd = (n: number | null | undefined) => (n === null || n === undefined ? null : money(n, s.currency))
  return (
    <>
      <Sec icon="user" title="About them">
        {row(COL_LABEL.source, r.cameFrom)}
        {loading && <><dt>Their answers</dt><dd>{quiet('Loading…')}</dd></>}
      </Sec>
      <Sec icon="chat" title="Contact">
        {row(COL_LABEL.email, r.email)}
        {row(COL_LABEL.phone, r.phone ? <>{showPhone(r.phone)}{r.noWhatsapp ? quiet(' · no WhatsApp') : null}</> : null)}
        {r.lastTouch && row('Last touch', `${r.lastTouch.what} · ${dayY(r.lastTouch.at.slice(0, 10))}`)}
      </Sec>
      <Sec icon="bed" title="Accommodation">
        {row('Code', s.ref)}
        {row('Dates', s.checkIn ? <>{dates(s.checkIn, s.checkOut)}{x?.nights ? ` · ${x.nights} nights` : ''}</> : 'No dates yet')}
        {row('Room', <>{s.room ?? (s.application ? `Apprentice application: ${s.application}` : s.nothingFree ? 'Nothing available (Waitlist)' : 'No room yet')}{x?.roomType && s.room !== x.roomType ? quiet(` · ${x.roomType}`) : null}{s.people > 1 ? ` · ${s.people} people` : ''}</>)}
        {x?.gender && row('Gender', x.gender)}
      </Sec>
      <Sec icon="handshake" title="Work-trade">
        {row(COL_LABEL.type, x ? <>{x.guestTypeLabel}{x.guestTypeSet ? '' : quiet(' · worked out from nights and hours')}</> : null)}
        {row(COL_LABEL.hours, x?.hours ? `${x.hours}` : x?.noWorkTrade ? quiet(NO_WORK_TRADE) : x?.guestType === 'volunteer' ? unknown : null)}
        {row('Bed and food', x?.elsewhere ? moneyElsewhere() : s.total !== null || x?.agreed ? 'As agreed with the team' : x?.apprentice ? `An apprentice: ${usd(x.apprentice)} a month, food included` : x?.covered ? `Their hours pay for a dorm bed · food ${usd(foodPerDay())} a day${x.owedNote === 'difference + food' ? ' · this place costs the difference' : ''}` : x?.hoursOff ? `Pays for the place, ${usd(x.hoursOff.perMonth)} off a month for ${x.hoursOff.hours} hours a week` : x?.hours ? 'Pays for the place' : null)}
      </Sec>
      <Sec icon="briefcase" title="Deal and payment">
        {x?.elsewhere ? row('Money', moneyElsewhere()) : <>
          {/* The same words as the stay page (lib/money.ts): a total, else "About" the price list's estimate */}
          {s.total !== null ? row(COL_LABEL.total, usd(s.total))
            : x?.estimate && x.toBePaid !== null ? row('About', <>{usd(x.toBePaid)}{x.vat ? quiet(` · ${x.vat}`) : null}</>)
            : row(COL_LABEL.total, x?.noAmount ? unknown : quiet('No total yet'))}
          {row(COL_LABEL.paid, x?.noAmount ? unknown : usd(x?.paid))}
          {s.total !== null && row('Still to pay', x?.noAmount ? unknown : usd(x?.toBePaid))}
          {r.money && row('Money', <Result tone={r.money.tone} icon={r.money.tone === 'neutral' ? null : undefined}>{r.money.label}</Result>)}
          {row(COL_LABEL.payMethod, v('payMethod'))}
        </>}
      </Sec>
      <NextStep text={r.nextStep} on={r.nextStepOn} actions={actions} />
    </>
  )
}

/** Next step, then the actions you can take now: the place to decide without leaving People */
function NextStep({ text, on, actions }: { text: string | null; on: string | null; actions: React.ReactNode }) {
  return (
    <section className="pp-sec pp-sec--facts">
      <h3><Icon name="clock" size={14} /> Next step</h3>
      <dl className="pp-dl"><dt>What</dt><dd>{text ? <>{text}{on ? ` · by ${dayY(on)}` : ''}</> : <span className="sty-quiet">None set</span>}</dd></dl>
      {actions}
    </section>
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
      <h3><Icon name="pin" size={14} /> Where they are</h3>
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

/** The stay page's sections, compact, with its labels: a heading and a short list each (the stay page has the long forms) */
/** The stays whose dates an admin can change from here: booked, from Approved to On site (stay_change_dates) */
const DATES_MOVE = ['confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site']

/** Accommodation › Dates, with Change for admins (Oz, 7 Dec: "edit the date from the little side window"): the stay and its
 *  room booking move together, as on the stay page and by dragging a bar on the Calendar */
function PanelDates({ stay, n, canEdit, onDone }: { stay: StayDetail['stay']; n: number | null; canEdit: boolean; onDone: () => void }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [inD, setIn] = useState('')
  const [outD, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const line = <>{dates(stay.check_in, stay.check_out)}{n ? ` · ${n} nights` : ''}</>
  if (!canEdit || !DATES_MOVE.includes(stay.stage)) return line
  if (!open) return <>{line} <button type="button" className="pp-edit" onClick={() => { setIn(stay.check_in ?? ''); setOut(stay.check_out ?? ''); setError(''); setOpen(true) }}>Change</button></>
  const onSite = stay.stage === 'on_site'
  const today = todayKey(COMMUNITY_TZ)
  const after = inD && outD && inD < outD ? nights(inD, outD) : null
  async function save() {
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/stays/admin/${stay.id}/dates`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ checkIn: inD, checkOut: outD }),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Failed (${res.status})`)
      setOpen(false)
      onDone()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="pp-dates">
      <label>Arrives<input className="v4-input" type="date" value={inD} max={onSite ? today : undefined} onChange={e => setIn(e.target.value)} /></label>
      <label>Leaves<input className="v4-input" type="date" value={outD} min={inD || undefined} onChange={e => setOut(e.target.value)} /></label>
      <p className="sty-quiet">{after && n && after !== n ? `${after} nights instead of ${n}. ` : ''}The room booking moves with them; the total stays as it is.{onSite && outD && outD < today ? ' They left already: Departed.' : ''}</p>
      {error && <p className="sty-error" role="alert">{error}</p>}
      <span className="pp-dates__row">
        <button type="button" className="v4-btn v4-btn--primary v4-btn--sm" disabled={busy || !inD || !outD || inD >= outD || (inD === stay.check_in && outD === stay.check_out)} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="v4-btn v4-btn--quiet v4-btn--sm" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
      </span>
    </div>
  )
}

function StaySections({ d, r, me, actions, canEditDates = false, onDone = () => {} }: { d: StayDetail; r: ContactRow; me?: string | null; actions: React.ReactNode; canEditDates?: boolean; onDone?: () => void }) {
  const { stay } = d
  const a = stay.answers ?? {}
  const booker = d.people.find(p => p.is_booker) ?? d.people[0]
  const phone = booker ? d.contacts.find(c => c.person_id === booker.id)?.phone ?? null : null
  const noWa = a.no_whatsapp === true
  const prof = booker ? d.profiles.find(x => x.id === booker.profile_id) : undefined
  const room = d.rooms.find(x => x.id === stay.item_id)?.name
  const n = nights(stay.check_in, stay.check_out)
  // One breakdown of the money, the stay page's (lib/money.ts): Booked before has none, a deal (or a deal note) beats
  // the estimate, the estimate is "About $X · incl. 10% VAT"
  const m = stayMoney(stay, d.payments, d.charges ?? [], stayEstimate(d), x => money(x, stay.currency))
  const toCheck = d.payments.filter(p => !p.checked_at && (p.claimed_at || p.wise_seen)).length
  const wt = workTradeOf(stay.hours_per_week, n)
  const quiet = (t: string) => <span className="sty-quiet">{t}</span>
  return (
    <>
      <Sec icon="user" title="About them">
        <dt>What they&apos;re doing in life</dt><dd>{a.about || quiet('Not said')}</dd>
        <dt>What brings them</dt><dd>{a.what_brings_you || quiet('Not said')}</dd>
        <dt>Work exchange before</dt><dd>{a.exchange_experience || quiet('Not said')}</dd>
        <dt>How they heard</dt><dd>{sourceLabel(stay.source_channel, stay.source_note, null, a.heard_from)}</dd>
        {d.otherStays.length > 0 && <><dt>Stayed before</dt><dd>{d.otherStays.map(o => `${dates(o.check_in, o.check_out)} (${STAGE_LABEL[o.stage]})`).join(', ')}</dd></>}
      </Sec>
      <Sec icon="chat" title={r.stay && !r.stay.isBooker && booker ? `Contact · ${booker.first_name} booked this stay` : 'Contact'}>
        <dt>Email</dt><dd>{booker?.email ? <a href={`mailto:${booker.email}`}>{booker.email}</a> : quiet('No email')}</dd>
        <dt>{noWa ? 'Phone' : 'WhatsApp'}</dt><dd>{phone ? <a href={(noWa ? telLink(phone) : whatsappLink(phone, waHello({ guest: booker?.first_name, me, stage: stay.stage }))) ?? undefined} target={noWa ? undefined : '_blank'} rel="noopener">{showPhone(phone)}</a> : quiet('No number')}{noWa && phone ? quiet(' · no WhatsApp') : null}</dd>
        <dt>Account</dt><dd>{prof ? (prof.account ? 'Has an account' : 'Placeholder profile (no account yet)') : 'No account yet'}</dd>
        {booker && <><dt>Private link</dt><dd>{linkStatus(booker, d.events)}</dd></>}
      </Sec>
      <Sec icon="bed" title="Accommodation">
        <dt>Room</dt><dd>{room ?? (stay.nothing_free ? 'Nothing they wanted was available' : 'No room yet')}{room && r.sheet?.roomType && r.sheet.roomType !== room ? quiet(` · ${r.sheet.roomType}`) : null}{stay.wish ? quiet(` · they'd like: ${stay.wish}`) : null}</dd>
        <dt>Dates</dt><dd><PanelDates stay={stay} n={n} canEdit={canEditDates} onDone={onDone} /></dd>
        <dt>Who&apos;s coming</dt><dd>{d.people.map(p => `${fullName(p)}${p.is_child ? ` (${p.age})` : ''}`).join(', ')}</dd>
        {stay.hold_until && stay.stage === 'confirmed' && <><dt>Held until</dt><dd>{dayAt(stay.hold_until)}</dd></>}
      </Sec>
      <Sec icon="handshake" title="Work-trade">
        {r.sheet && <><dt>Type</dt><dd>{r.sheet.guestTypeLabel}{r.sheet.guestTypeSet ? null : quiet(' · worked out from nights and hours')}</dd></>}
        {stay.hours_per_week ? <>
          <dt>Hours a week</dt><dd>{stay.hours_per_week}</dd>
          {/* The rule in words, as the stay page says it; a deal the team made beats the rule (STAY-3535's "full work
              exchange for a private room" showed the dorm-bed rule and $600 of food) */}
          <dt>Bed and food</dt><dd>{m.kind === 'deal' || m.kind === 'note' ? 'As agreed with the team' : m.kind === 'elsewhere' ? m.label
            : isApprentice(d.staff?.guest_type) ? `An apprentice: ${money(apprenticePerMonth(), stay.currency)} a month, food included`
            : wt.covered ? <>Their hours pay for a dorm bed{wt.perDay ? `; food is ${money(wt.perDay, stay.currency)} a day` : ''}{room && !(d.rooms.find(x => x.id === stay.item_id)?.tags ?? []).includes('dorm-bed') ? quiet(' · this place costs the difference') : null}{r.sheet?.foodCharged ? quiet(' · food is in the extra charges instead') : null}</>
            : `They pay for the place (${wt.fromHours}+ hours a week${workTradeLength()} cover a dorm bed)`}</dd>
          <dt>Would help with</dt><dd>{stay.skills.length ? stay.skills.join(', ') : quiet('Not said')}</dd>
          {a.daily_work && <><dt>Own job or projects</dt><dd>{DAILY[String(a.daily_work)] ?? String(a.daily_work)}</dd></>}
        </> : <><dt>Hours a week</dt><dd>{stay.entered_via === 'hand' && r.sheet?.guestType === 'volunteer' ? <span className="pp-unknown">not recorded</span> : quiet(stay.entered_via === 'hand' ? '–' : NO_WORK_TRADE)}</dd></>}
      </Sec>
      <Sec icon="briefcase" title="Deal and payment">
        <PanelMoney m={m} stay={stay} toCheck={toCheck} />
        {stay.stage !== 'not_coming' && !stay.booked_before && <><dt>Agreements</dt><dd>{stay.agreed_at ? `Agreed ${dayAt(stay.agreed_at)}` : quiet('Not yet')}</dd></>}
      </Sec>
      <NextStep text={d.staff?.next_step ?? null} on={d.staff?.next_step_on ?? null} actions={actions} />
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

/** Deal and payment, compact: the stay page's breakdown (StayPage › MoneyView) as rows of the panel's list */
function PanelMoney({ m, stay, toCheck }: { m: StayMoney; stay: StayDetail['stay']; toCheck: number }) {
  const $ = (n: number) => money(n, stay.currency)
  const quiet = (t: string) => <span className="sty-quiet">{t}</span>
  const check = toCheck ? <> <Result tone="attention">{toCheck} to check</Result></> : null
  if (m.kind === 'elsewhere') return <><dt>Money</dt><dd>{m.label}</dd></>
  const paid = m.paid > 0 ? <><dt>Paid</dt><dd>{$(m.paid)}{check}</dd></> : null
  const extras = m.extras > 0 ? <><dt>Extras</dt><dd>{$(m.extras)}</dd></> : null
  if (stay.stage === 'not_coming') return <><dt>Paid</dt><dd>{m.paid > 0 ? $(m.paid) : quiet('Nothing')}{quiet(stay.closed_as === 'declined' ? ' · declined' : ' · cancelled')}</dd></>
  if (m.kind === 'deal') return <>
    <dt>Total</dt><dd><b>{$(m.total)}</b>{m.note ? quiet(` · ${m.note}`) : null}</dd>
    {m.deposit !== null && <><dt>Deposit</dt><dd>{$(m.deposit)}</dd></>}
    {extras}{paid}
    <dt>Still to pay</dt><dd>{m.due > 0 ? <b>{$(m.due)}</b> : <Result tone="good">Paid</Result>}{!paid && check}</dd>
  </>
  if (m.kind === 'note') return <>
    <dt>Deal</dt><dd>{m.note}</dd>
    <dt>Total</dt><dd>{quiet('Not set yet: set it on the stay page so what they pay shows everywhere')}</dd>
    {extras}{paid}
    {m.due !== null && m.due > 0 && <><dt>Still to pay</dt><dd><b>{$(m.due)}</b>{quiet(' (the extras)')}</dd></>}
  </>
  if (m.kind === 'estimate') return <>
    <dt>Deal</dt><dd>{quiet('No deal yet. By the price list:')}</dd>
    {m.lines.map(l => <Fragment key={l.label}><dt>{l.label}</dt><dd>{l.minus ? '− ' : ''}{$(Math.round(l.amount))}</dd></Fragment>)}
    <dt>About</dt><dd><b>{$(Math.round(m.total))}</b>{m.vat ? quiet(` · ${m.vat}`) : null}</dd>
    {extras}{paid}
  </>
  return <>
    <dt>Total</dt><dd>{quiet(`No total yet${stay.item_id ? '' : ': pick a place and dates for an estimate'}`)}</dd>
    {extras}{paid}
  </>
}
