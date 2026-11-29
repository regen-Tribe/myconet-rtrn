'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Button, Icon, Result, Tag, type IconName } from '@/core/components/v4'
import { CircleSeal } from '@/core/components/v4/CircleSeal'
import { useCircles } from '@/core/components/CirclesProvider'
import { toStayPrices } from '@/modules/m15-bookings/lib/pricing'
import { stayPrice, workTradeOf } from '../lib/work-trade'
import { StatusPill } from './StatusPill'
import { createClient } from '@/core/lib/supabase/client'
import { balanceDue, defaultDeposit, nights } from '../lib/deal'
import { paymentReady } from '../lib/config'
import { EVENT_LABEL } from '../lib/event-words'
import { canMoveStage, EARLY, STAGES, STAGE_LABEL, statusOf, type Stage } from '../lib/stages'
import { dates, day, fullName, money, sourceLabel, smsLink, telLink, whatsappLink, dayAt, when } from '../lib/show'
import type { StayAccess, StayEventRow } from '../lib/types'
import type { StayDetail } from './admin-server'

const EVENT_WORDS = EVENT_LABEL
const DAILY: Record<string, string> = { no: 'No', part_time: 'Yes, part-time', full_time: 'Yes, full-time' }

function eventLine(e: StayEventRow): string {
  if (e.kind === 'stage') return `${STAGE_LABEL[e.data.from as Stage] ?? e.data.from} → ${STAGE_LABEL[e.data.to as Stage] ?? e.data.to}`
  if (e.kind === 'confirmed') return `Total ${money(Number(e.data.total))}, deposit ${money(Number(e.data.deposit))}, held until ${dayAt(String(e.data.hold_until ?? ''))}`
  if (e.kind === 'checked') return `${money(Number(e.data.amount))} · ${money(Number(e.data.paid))} paid in all`
  return e.body ?? ''
}

export function StayPage({ d: loaded, access, meetLink, holdDays }: { d: StayDetail; access: StayAccess; meetLink: string; holdDays: number }) {
  const router = useRouter()
  const supabase = createClient()
  // The stay as last read: the server's first, then read again after each action on the page (reload)
  const [d, setD] = useState(loaded)
  const [seen, setSeen] = useState(loaded)
  if (loaded !== seen) { setSeen(loaded); setD(loaded) }
  const { stay } = d
  const [busy, setBusy] = useState('')
  // An action's error shows beside the button that caused it (a live test: Confirm's "already booked"
  // showed at the top of the page while the admin was down at the button, so nothing seemed to happen)
  const [error, setError] = useState<ActionError | null>(null)
  // Confirm or decline sits folded in Deal and payment until it's asked for
  const [deciding, setDeciding] = useState(false)
  const [editingRoom, setEditingRoom] = useState(false)
  const circles = useCircles()
  const booker = d.people.find(p => p.is_booker) ?? d.people[0]
  const phone = booker ? d.contacts.find(c => c.person_id === booker.id)?.phone ?? null : null
  const room = d.rooms.find(r => r.id === stay.item_id)?.name
  const n = nights(stay.check_in, stay.check_out)
  const clash = d.sameRoom.filter(s => [...EARLY, 'waiting_list', 'confirmed', 'deposit_paid', 'fully_paid', 'arriving', 'on_site'].includes(s.stage))
  const due = balanceDue(stay.total_amount, d.payments)

  async function run(label: string, fn: () => Promise<{ error: { message: string } | null } | Response>) {
    setBusy(label); setError(null)
    try {
      const res = await fn()
      if (res instanceof Response) {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Failed (${res.status})`)
      } else if (res.error) throw new Error(res.error.message)
      // Read the stay again so nothing stale stays on screen; the forms keep what's typed in them. router.refresh()
      // alone left the old status (seen after Confirm) and the old room's warning (after Save)
      // until a reload, and a reload emptied the forms and flashed "Member" in the top bar.
      const again = await fetch(`/api/stays/admin/${stay.id}`, { cache: 'no-store' })
      if (again.ok) setD(await again.json() as StayDetail)
      if (label === 'confirm' || label === 'decline') setDeciding(false)
      if (label === 'room') setEditingRoom(false)
      router.refresh()
    } catch (e) {
      setError({ at: label, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy('')
    }
  }

  const stages = STAGES.filter(s => s === stay.stage || canMoveStage(stay.stage, s, access))

  // The one next action, as on People (Sonia: "the one next action as the main button, plus WhatsApp and More")
  // "I don't have WhatsApp": Call and Text instead of wa.me
  const noWa = stay.answers?.no_whatsapp === true
  const wa = noWa ? null : whatsappLink(phone)
  const toCheck = d.payments.find(p => !p.checked_at && (p.claimed_at || p.wise_seen))
  const canDecide = access.admin && ['lead', 'new', 'talking', 'call_booked', 'waiting_list', 'confirmed'].includes(stay.stage)
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const logWa = () => void supabase.from('stay_events').insert({ stay_id: stay.id, kind: 'whatsapp', body: 'Opened WhatsApp' })
  const logCall = () => void supabase.from('stay_events').insert({ stay_id: stay.id, kind: 'call', body: 'Called' })
  const primary: { label: string; icon: 'check-circle' | 'chat' | 'check' | 'mail' | 'clock' | 'phone'; href?: string; onClick?: () => void } =
    toCheck && access.admin ? { label: 'Check payment', icon: 'check-circle', onClick: () => go('sty-pay') }
    : stay.stage === 'new' && wa ? { label: 'Reply on WhatsApp', icon: 'chat', href: wa, onClick: logWa }
    : stay.stage === 'new' && noWa && phone ? { label: 'Call them (no WhatsApp)', icon: 'phone', href: telLink(phone)!, onClick: logCall }
    : [...EARLY, 'waiting_list'].includes(stay.stage) && access.admin && stay.item_id && stay.check_in && stay.check_out ? { label: 'Approve', icon: 'check', onClick: () => { setDeciding(true); setTimeout(() => go('sty-deal'), 50) } }
    : stay.stage === 'confirmed' && booker?.email ? { label: 'Send the Finish booking link', icon: 'mail', onClick: () => void run('link', () => fetch(`/api/stays/admin/${stay.id}/send-link`, { method: 'POST' })) }
    : { label: 'Set a next step', icon: 'clock', onClick: () => go('sty-next') }
  const roomRow = d.rooms.find(r => r.id === stay.item_id)
  const adults = d.people.filter(p => !p.is_child).length || 1
  // With 20+ hours a week: the dorm bed for the hours, food a day (lib/work-trade.ts), as the guest's page says
  const priced = (r: typeof d.rooms[number]) => ({ tags: r.tags ?? [], prices: toStayPrices(r.stay_prices) })
  const est = roomRow ? stayPrice(priced(roomRow), d.rooms.map(priced), adults, stay.check_in, stay.check_out, stay.hours_per_week) : null
  const a = stay.answers ?? {}
  const prof = booker ? d.profiles.find(x => x.id === booker.profile_id) : undefined

  return (
    <div className="v4-page sty sty-stay">
      <header className="sty-head">
        <h1 className="v4-ph__title">{booker ? fullName(booker) : 'A stay'}{d.people.length > 1 ? ` + ${d.people.length - 1}` : ''}</h1>
        <p className="sty-sub">
          <StatusPill status={statusOf(stay.stage, stay.closed_as)} /> <span>{dates(stay.check_in, stay.check_out)}{n ? ` · ${n} nights` : ''}</span> <span className="sty-ref">{stay.ref}</span>
        </p>
        <div className="sty-actions">
          <Button size="sm" icon={primary.icon} href={primary.href} onClick={primary.onClick} disabled={!!busy}>{primary.label}</Button>
          {wa && primary.href !== wa && <Button size="sm" variant="secondary" icon="chat" href={wa} onClick={logWa}>WhatsApp</Button>}
          {noWa && phone && <>{primary.href !== telLink(phone) && <Button size="sm" variant="secondary" icon="phone" href={telLink(phone)!} onClick={logCall}>Call</Button>}<Button size="sm" variant="secondary" icon="chat" href={smsLink(phone)!}>Text</Button></>}
          <details className="sty-more">
            <summary className="v4-btn v4-btn--secondary v4-btn--sm"><span>More</span></summary>
            <div className="sty-more__menu">
              {booker?.email && <Button size="sm" variant="secondary" icon="mail" disabled={!!busy} onClick={() => run('link', () => fetch(`/api/stays/admin/${stay.id}/send-link`, { method: 'POST' }))}>{booker.link_sent_at ? 'Send their link again' : 'Send the private link'}</Button>}
              {meetLink && <Button size="sm" variant="secondary" icon="calendar" onClick={() => { void navigator.clipboard?.writeText(meetLink); void supabase.from('stay_events').insert({ stay_id: stay.id, kind: 'call', body: 'Copied the Meet booking link' }) }}>Copy the Meet link</Button>}
              {stages.length > 1 && (
                <label className="sty-stage">
                  <span className="sr-only">Change the status</span>
                  <select className="v4-select" value={stay.stage} disabled={!!busy} onChange={e => run('stage', async () => await supabase.from('stays').update({ stage: e.target.value }).eq('id', stay.id))}>
                    {stages.map(s => <option key={s} value={s}>{s === stay.stage ? `Status: ${STAGE_LABEL[s]}` : `Change to ${STAGE_LABEL[s]}`}</option>)}
                  </select>
                </label>
              )}
            </div>
          </details>
        </div>
        <Oops error={error} at={['link', 'stage']} />
      </header>

      {/* Sections in Sonia's order: About them · Contact · Accommodation · Work-trade · Deal and payment · Next step · Log */}
      <div className="sty-grid">
        <div className="sty-main">
          <Section icon="user" title="About them">
            {booker && d.photos?.[booker.id] && (
              // The photo sent with the booking (private: the team sees it by a signed link)
              <img className="sty-photo" src={d.photos[booker.id]} alt={`Photo of ${fullName(booker)}`} />
            )}
            <dl className="sty-dl">
              <dt>What they&apos;re doing in life</dt><dd>{a.about || <span className="sty-quiet">Not said</span>}</dd>
              <dt>What brings them</dt><dd>{a.what_brings_you || <span className="sty-quiet">Not said</span>}</dd>
              <dt>How they heard</dt><dd>{sourceLabel(stay.source_channel, stay.source_note, null, a.heard_from)}{stay.entered_via === 'hand' ? ' (added by hand)' : stay.entered_via === 'portal' ? ' (Stay with us, from the portal)' : ''}</dd>
              <dt>Shown to members</dt><dd>{a.show_profile === true ? 'Yes' : a.show_profile === false ? 'No' : prof ? (prof.approved ? 'In Members' : 'Not yet') : 'No profile yet'}</dd>
              {/* A row like the others (the coordinator's phone check: it was a bigger full-width line) */}
              {d.otherStays.length > 0 && <><dt>Stayed before</dt><dd>{d.otherStays.map(o => <Link key={o.id} href={`/admin/stays/${o.id}`}>{dates(o.check_in, o.check_out)} ({STAGE_LABEL[o.stage]})</Link>).reduce<React.ReactNode[]>((acc, x, i) => (i ? [...acc, ', ', x] : [x]), [])}</dd></>}
            </dl>
          </Section>

          <Section icon="chat" title="Contact">
            <dl className="sty-dl">
              <dt>Email</dt><dd>{booker?.email ? <a href={`mailto:${booker.email}`}>{booker.email}</a> : <span className="sty-quiet">No email</span>}</dd>
              {noWa
                ? <><dt>Phone</dt><dd>{phone ? <><a href={telLink(phone)!} onClick={logCall}>{phone}</a> <span className="sty-quiet">· No WhatsApp: call or text</span></> : <span className="sty-quiet">No number</span>}</dd></>
                : <><dt>WhatsApp</dt><dd>{phone && wa ? <a href={wa} target="_blank" rel="noopener" onClick={logWa}>{phone}</a> : <span className="sty-quiet">No number</span>}</dd></>}
              {phone && countryOf(phone) && <><dt>Country</dt><dd>{countryOf(phone)} <span className="sty-quiet">(from the number)</span></dd></>}
              <dt>Account</dt><dd>{prof ? (prof.approved ? 'Has an account' : 'Placeholder profile') : 'No account yet'}{prof?.username && <> · <Link href={`/u/${prof.username}`}>Profile</Link></>}</dd>
              {booker && !booker.is_child && <><dt>Private link</dt><dd>{booker.link_opened_at ? `Opened ${dayAt(booker.link_opened_at)}` : booker.link_sent_at ? 'Sent, not opened yet' : 'Not sent'}</dd></>}
              {a.keep_posted !== undefined && <><dt>News by email</dt><dd>{a.keep_posted ? 'Yes' : 'No'}</dd></>}
            </dl>
            {d.emergency.length > 0 && <p className="sty-quiet">Emergency: {d.emergency.map(em => [em.name, em.relation, em.phone].filter(Boolean).join(' · ')).join('; ')}</p>}
          </Section>

          <Section id="sty-room" icon="bed" title="Accommodation">
            <div className="sty-place">
              {roomRow?.photo_url ? <img src={roomRow.photo_url} alt="" /> : <span className="sty-place__ph"><Icon name="bed" size={22} /></span>}
              <span>
                <b>{room ?? (stay.nothing_free ? 'Nothing they wanted was available' : 'No room yet')}</b>
                <small>{dates(stay.check_in, stay.check_out)}{n ? ` · ${n} nights` : ''}{est ? ` · about ${money(Math.round(est.total), stay.currency)}${est.workTrade ? ` (work-trade: ${est.workTrade.dorm ? 'dorm bed for the hours' : `${money(Math.round(est.workTrade.credit), stay.currency)} off for the hours`}, food ${money(est.workTrade.perDay, stay.currency)} a day)` : ''}` : ''}</small>
                {stay.wish && <small>They&apos;d like: {stay.wish}</small>}
              </span>
            </div>
            {clash.length > 0 && <p><Result tone="attention">Same room and nights as {clash.map(c => c.ref).join(', ')}</Result></p>}
            {stay.booking_id && <p className="sty-quiet">Booked in the calendar{stay.hold_until ? `, held until ${dayAt(stay.hold_until)}` : ''}. <Link href="/admin/bookings">Who stays where</Link></p>}
            <h3 className="sty-h3">Who&apos;s coming</h3>
            <ul className="sty-people">
              {d.people.map(p => {
                const c = d.contacts.find(x => x.person_id === p.id)
                return (
                  <li key={p.id}>
                    <b>{fullName(p)}{p.is_child ? `, ${p.age} (child)` : ''}</b>{p.is_booker && <Tag>Booker</Tag>}
                    {!p.is_booker && <small>{[p.email, c?.phone].filter(Boolean).join(' · ')}</small>}
                  </li>
                )
              })}
            </ul>
            {access.admin && <RoomEditor d={d} busy={busy} run={run} open={editingRoom} setOpen={setEditingRoom} />}
            <Oops error={error} at={['room']} />
          </Section>

          <Section icon="handshake" title="Work-trade">
            {stay.hours_per_week ? (
              <dl className="sty-dl">
                <dt>Hours a week</dt><dd>{stay.hours_per_week}</dd>
                <dt>Bed and food</dt><dd>{(() => {
                  const wt = workTradeOf(stay.hours_per_week, n), w = est?.workTrade
                  if (w) return w.dorm
                    ? <>Dorm bed covered by their hours · food {money(w.perDay, stay.currency)} a day ({money(w.food, stay.currency)})</>
                    : <>Their hours pay for a dorm bed: this place costs the difference, {money(est!.total - w.food, stay.currency)}, plus food {money(w.food, stay.currency)} = {money(est!.total, stay.currency)}</>
                  return wt.covered
                    ? <>Dorm bed covered by their hours · food {money(wt.perDay, stay.currency)} a day{wt.food !== null ? ` (${money(wt.food, stay.currency)} for ${n} nights)` : ''}</>
                    : <>Pays for the room ({wt.fromHours}+ hours a week cover a dorm bed)</>
                })()}</dd>
                <dt>Would help with</dt><dd>{stay.skills.length ? <span className="sty-seals">{stay.skills.map(sk => <span key={sk}><CircleSeal slug={circles.list.find(c => c.name === sk)?.slug} size={18} />{sk}</span>)}</span> : <span className="sty-quiet">Not said</span>}</dd>
                <dt>Daily work for their own projects</dt><dd>{a.daily_work ? DAILY[String(a.daily_work)] ?? String(a.daily_work) : <span className="sty-quiet">Not said</span>}</dd>
                <dt>Work exchange before</dt><dd>{a.exchange_experience || <span className="sty-quiet">Not said</span>}</dd>
              </dl>
            ) : <p className="sty-quiet">No work-trade this stay.</p>}
          </Section>
        </div>

        <aside className="sty-side">
          <section id="sty-deal" className="v4-card sty-block">
            <h2 className="sty-h2 sty-sec-h"><Icon name="briefcase" size={18} /> Deal and payment</h2>
            {stay.total_amount === null ? <p className="sty-quiet">Set when an admin approves.</p> : (
              <dl className="sty-dl">
                <dt>Total</dt><dd>{money(stay.total_amount, stay.currency)}</dd>
                <dt>Deposit</dt><dd>{money(stay.deposit_amount, stay.currency)}</dd>
                <dt>Still to pay</dt><dd>{money(due, stay.currency)}</dd>
                {stay.deal_note && <><dt>Note</dt><dd>{stay.deal_note}</dd></>}
                <dt>Agreements</dt><dd>{stay.agreed_at ? `Agreed ${dayAt(stay.agreed_at)} (version ${stay.agreements_version})` : 'Not yet'}</dd>
              </dl>
            )}
            {canDecide && (deciding
              ? <Decide d={d} holdDays={holdDays} busy={busy} run={run} error={error}
                  changeRoom={() => { setEditingRoom(true); setTimeout(() => go('sty-room'), 50) }} />
              : <Button size="sm" variant="secondary" icon="check" onClick={() => setDeciding(true)}>{stay.stage === 'confirmed' ? 'Change the deal' : 'Approve or decline'}</Button>)}
          </section>
          <div id="sty-pay"><Payments d={d} access={access} busy={busy} run={run} error={error} /></div>
          <div id="sty-next"><NextStep d={d} busy={busy} run={run} error={error} /></div>
          <Log d={d} busy={busy} run={run} error={error} />
        </aside>
      </div>
    </div>
  )
}

/** A section card with an icon and a title (the stay page's order: Sonia, 28 Nov) */
function Section({ id, icon, title, children }: { id?: string; icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="v4-card sty-block">
      <h2 className="sty-h2 sty-sec-h"><Icon name={icon} size={18} /> {title}</h2>
      {children}
    </section>
  )
}

/** The country a WhatsApp number's code belongs to, for the commonest codes (shown as a hint) */
function countryOf(phone: string): string | null {
  const codes: [string, string][] = [
    ['+506', 'Costa Rica'], ['+507', 'Panama'], ['+505', 'Nicaragua'], ['+351', 'Portugal'], ['+353', 'Ireland'], ['+972', 'Israel'],
    ['+44', 'United Kingdom'], ['+49', 'Germany'], ['+33', 'France'], ['+34', 'Spain'], ['+39', 'Italy'], ['+31', 'Netherlands'],
    ['+41', 'Switzerland'], ['+43', 'Austria'], ['+45', 'Denmark'], ['+46', 'Sweden'], ['+47', 'Norway'], ['+32', 'Belgium'],
    ['+61', 'Australia'], ['+64', 'New Zealand'], ['+52', 'Mexico'], ['+54', 'Argentina'], ['+55', 'Brazil'], ['+56', 'Chile'],
    ['+57', 'Colombia'], ['+51', 'Peru'], ['+91', 'India'], ['+1', 'United States or Canada'],
  ]
  return codes.find(([c]) => phone.startsWith(c))?.[1] ?? null
}

type Run = (label: string, fn: () => Promise<{ error: { message: string } | null } | Response>) => Promise<void>
type ActionError = { at: string; text: string }

/** An action's error, shown where its button is, and scrolled into view if it's off screen */
function Oops({ error, at }: { error: ActionError | null; at: string[] }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const show = !!error && at.includes(error.at)
  useEffect(() => { if (show) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [show, error])
  return show ? <p ref={ref} className="sty-error" role="alert">{error!.text}</p> : null
}

/* Admins only: say yes (with the total, the deposit and how long the room is held) or no */
function Decide({ d, holdDays, busy, run, error, changeRoom }: { d: StayDetail; holdDays: number; busy: string; run: Run; error: ActionError | null; changeRoom: () => void }) {
  const s = d.stay
  const [total, setTotal] = useState(s.total_amount?.toString() ?? '')
  const [deposit, setDeposit] = useState(s.deposit_amount?.toString() ?? '')
  const [hold, setHold] = useState(String(holdDays))
  const [note, setNote] = useState(s.deal_note ?? '')
  const [payLink, setPayLink] = useState(s.pay_link ?? '')
  const [balanceLink, setBalanceLink] = useState(s.balance_link ?? '')
  const [reason, setReason] = useState('')
  const [declining, setDeclining] = useState(false)
  const ready = !!s.item_id && !!s.check_in && !!s.check_out
  const t = Number(total)
  // Work-trade: 20+ hours a week cover the bed, and the stay pays only its food (lib/work-trade.ts)
  // Work-trade (lib/work-trade.ts, #128): the total stayPrice gives (a dorm bed: food only; a nicer place: the difference plus food)
  const priced = (r: typeof d.rooms[number]) => ({ tags: r.tags ?? [], prices: toStayPrices(r.stay_prices) })
  const roomRow = d.rooms.find(r => r.id === s.item_id)
  const est = roomRow ? stayPrice(priced(roomRow), d.rooms.map(priced), d.people.filter(p => !p.is_child).length || 1, s.check_in, s.check_out, s.hours_per_week) : null
  const wt = est?.workTrade ?? null
  const suggest = wt ? Math.round(est!.total * 100) / 100 : null
  const confirm = () => run('confirm', () => fetch(`/api/stays/admin/${s.id}/confirm`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ total: t, deposit: deposit === '' ? defaultDeposit(t) : Number(deposit), holdDays: Number(hold) || holdDays, note: note || null, payLink, balanceLink }),
  }))
  return (
    <section className="v4-card sty-block sty-decide">
      <h2 className="sty-h2">{s.stage === 'confirmed' ? 'Change the deal' : 'Approve or decline'}</h2>
      {!ready && <p className="sty-quiet">Pick a room and dates below first.</p>}
      {ready && d.bedTaken && (
        // The calendar would refuse Confirm: say so here, with the way out (a live test)
        <p className="sty-taken">
          <Result tone="attention">{d.bedTaken.refs.length
            ? `This room is already booked on some of these nights, by ${d.bedTaken.refs.join(', ')}.`
            : 'This room is already booked on some of these nights (in Bookings).'}</Result>
          <Button size="sm" variant="secondary" icon="bed" onClick={changeRoom}>Change room or dates</Button>
        </p>
      )}
      {wt && suggest !== null && (
        <p className="sty-quiet">{s.hours_per_week} hours a week pay for a dorm bed: {wt.dorm ? <>the total is the food, {money(wt.perDay, s.currency)} a day</> : <>this place costs the difference from a dorm bed plus food ({money(wt.perDay, s.currency)} a day)</>} = <b>{money(suggest, s.currency)}</b>.{' '}
          {total !== String(suggest) && <Button size="sm" variant="quiet" onClick={() => { setTotal(String(suggest)); setDeposit(''); if (!note) setNote(`${s.hours_per_week} hours a week of work-trade pay for a dorm bed; food ${money(wt.perDay, s.currency)} a day`) }}>Use {money(suggest, s.currency)}</Button>}</p>
      )}
      <div className="sty-form">
        <label>Total<input className="v4-input" inputMode="decimal" value={total} onChange={e => { setTotal(e.target.value); setDeposit('') }} placeholder="e.g. 1400" /></label>
        <label>Deposit<input className="v4-input" inputMode="decimal" value={deposit} onChange={e => setDeposit(e.target.value)} placeholder={t > 0 ? String(defaultDeposit(t)) : ''} /></label>
        <label>Hold, days<input className="v4-input" inputMode="numeric" value={hold} onChange={e => setHold(e.target.value)} /></label>
        <label className="sty-wide">Note on the deal (the guest sees it)<input className="v4-input" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. 10% off for 5 hours a week" /></label>
        <label className="sty-wide">Wise payment link for the deposit<input className="v4-input" type="url" value={payLink} onChange={e => setPayLink(e.target.value)} placeholder="https://wise.com/pay/…" /></label>
        <label className="sty-wide">Wise link for the balance (optional)<input className="v4-input" type="url" value={balanceLink} onChange={e => setBalanceLink(e.target.value)} placeholder="https://wise.com/pay/…" /></label>
        <p className="sty-quiet sty-wide">In Wise, put <b>{s.ref}</b> in each link&apos;s name, so the payment is easy to find. {paymentReady()
          ? 'Without a link the guest sees the account details.'
          : 'Not set up yet: the config has no Wise account details, so without a link the guest is told you\'ll send them on WhatsApp.'}</p>
      </div>
      <div className="sty-row">
        <Button disabled={!ready || !!d.bedTaken || !(t >= 0) || total === '' || !!busy} onClick={confirm}>{busy === 'confirm' ? 'Approving…' : d.bedTaken ? 'Change the room first' : s.stage === 'confirmed' ? 'Save the deal' : 'Approve'}</Button>
        {s.stage !== 'confirmed' && !declining && <Button variant="secondary" onClick={() => setDeclining(true)}>Decline</Button>}
      </div>
      <Oops error={error} at={['confirm']} />
      {declining && (
        <div className="sty-form">
          <label className="sty-wide">Why (for the team only)<input className="v4-input" value={reason} onChange={e => setReason(e.target.value)} /></label>
          <div className="sty-row">
            <Button variant="danger" disabled={!!busy} onClick={() => run('decline', () => fetch(`/api/stays/admin/${s.id}/decline`, {
              method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason }),
            }))}>Decline this stay</Button>
            <Button variant="quiet" onClick={() => setDeclining(false)}>Cancel</Button>
          </div>
          <Oops error={error} at={['decline']} />
        </div>
      )}
    </section>
  )
}

/* Admins: the room and dates (before the guest pays; confirming again moves the booking) */
function RoomEditor({ d, busy, run, open, setOpen }: { d: StayDetail; busy: string; run: Run; open: boolean; setOpen: (v: boolean) => void }) {
  const s = d.stay
  const supabase = createClient()
  const [item, setItem] = useState(s.item_id ?? '')
  const [inD, setIn] = useState(s.check_in ?? '')
  const [outD, setOut] = useState(s.check_out ?? '')
  if (!['new', 'talking', 'call_booked', 'waiting_list', 'confirmed'].includes(s.stage)) return null
  if (!open) return <Button size="sm" variant="quiet" onClick={() => setOpen(true)}>Change room or dates</Button>
  return (
    <div className="sty-form">
      <label className="sty-wide">Room<select className="v4-select" value={item} onChange={e => setItem(e.target.value)}><option value="">No room yet</option>{d.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label>Arrives<input className="v4-input" type="date" value={inD} onChange={e => setIn(e.target.value)} /></label>
      <label>Leaves<input className="v4-input" type="date" value={outD} onChange={e => setOut(e.target.value)} /></label>
      <div className="sty-row">
        <Button size="sm" disabled={!!busy || (!!inD && !!outD && inD >= outD)} onClick={() => run('room', async () => {
          const r = await supabase.from('stays').update({ item_id: item || null, check_in: inD || null, check_out: outD || null, nothing_free: item ? false : s.nothing_free }).eq('id', s.id)
          if (!r.error) await supabase.from('stay_events').insert({ stay_id: s.id, kind: 'note', body: `Room and dates changed${s.stage === 'confirmed' ? ': confirm again to move the booking' : ''}` })
          return r
        })}>Save</Button>
        <Button size="sm" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  )
}

function Payments({ d, access, busy, run, error }: { d: StayDetail; access: StayAccess; busy: string; run: Run; error: ActionError | null }) {
  const supabase = createClient()
  const [amount, setAmount] = useState('')
  const open = async (path: string) => {
    const { data } = await supabase.storage.from('stay-payments').createSignedUrl(path, 300)
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener')
  }
  return (
    <section className="v4-card sty-block">
      <h2 className="sty-h2">Payments</h2>
      {d.payments.length === 0 && <p className="sty-quiet">Nothing paid yet.</p>}
      <ul className="sty-pays">
        {d.payments.map(p => (
          <li key={p.id}>
            <b>{money(p.amount, p.currency)} {p.kind === 'balance' ? 'balance' : p.kind === 'full' ? 'whole stay' : 'deposit'}</b>
            <small>{[p.source === 'manual' ? 'recorded by the team' : p.source === 'wise-email' ? 'from a Wise email' : null, p.claimed_at && `says paid ${dayAt(p.claimed_at)}`, p.wise_seen ? `Wise: ${money(Number(p.wise_seen.amount), String(p.wise_seen.currency ?? p.currency))} ${p.wise_seen.reference ?? ''}` : null].filter(Boolean).join(' · ')}</small>
            {p.screenshot_path && <Button size="sm" variant="quiet" onClick={() => open(p.screenshot_path!)}>Screenshot</Button>}
            {p.checked_at ? <Result tone="good">Checked {dayAt(p.checked_at)}</Result>
              : access.admin ? <Button size="sm" disabled={!!busy} onClick={() => run('check', () => fetch(`/api/stays/admin/${d.stay.id}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ payment: p.id }) }))}>Checked</Button>
              : <Result tone="attention">To check</Result>}
          </li>
        ))}
      </ul>
      {access.admin && d.stay.total_amount !== null && (
        <div className="sty-row">
          <input className="v4-input sty-input" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount received" aria-label="Amount received" />
          <Button size="sm" variant="secondary" disabled={!!busy || !(Number(amount) > 0)} onClick={() => run('pay', async () => {
            const r = await fetch(`/api/stays/admin/${d.stay.id}/check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ record: Number(amount) }) })
            if (r.ok) setAmount('')
            return r
          })}>Record and check</Button>
        </div>
      )}
      <Oops error={error} at={['check', 'pay']} />
    </section>
  )
}

function NextStep({ d, busy, run, error }: { d: StayDetail; busy: string; run: Run; error: ActionError | null }) {
  const supabase = createClient()
  const [text, setText] = useState(d.staff?.next_step ?? '')
  const [on, setOn] = useState(d.staff?.next_step_on ?? '')
  const changed = text !== (d.staff?.next_step ?? '') || on !== (d.staff?.next_step_on ?? '')
  return (
    <section className="v4-card sty-block">
      <h2 className="sty-h2">Next step</h2>
      <div className="sty-form">
        <label className="sty-wide">What<input className="v4-input" value={text} onChange={e => setText(e.target.value)} placeholder="e.g. Send the Meet link" /></label>
        <label>By<input className="v4-input" type="date" value={on} onChange={e => setOn(e.target.value)} /></label>
      </div>
      {changed && <Button size="sm" disabled={!!busy} onClick={() => run('next', async () => {
        const r = await supabase.from('stay_staff').upsert({ stay_id: d.stay.id, next_step: text || null, next_step_on: on || null })
        if (!r.error && text) await supabase.from('stay_events').insert({ stay_id: d.stay.id, kind: 'next_step', body: `${text}${on ? ` · by ${day(on)}` : ''}` })
        return r
      })}>Save</Button>}
      <Oops error={error} at={['next']} />
    </section>
  )
}

function Log({ d, busy, run, error }: { d: StayDetail; busy: string; run: Run; error: ActionError | null }) {
  const supabase = createClient()
  const [note, setNote] = useState('')
  const [kind, setKind] = useState<'note' | 'whatsapp' | 'call'>('note')
  // The newest lines, then Show all: no scroll box inside the page, which traps the thumb on a phone
  const [all, setAll] = useState(false)
  const shown = all ? d.events : d.events.slice(0, LOG_FIRST)
  return (
    <section className="v4-card sty-block">
      <h2 className="sty-h2">Log</h2>
      <div className="sty-row">
        <select className="v4-select sty-input sty-input--kind" value={kind} onChange={e => setKind(e.target.value as typeof kind)} aria-label="Kind">
          <option value="note">Note</option><option value="whatsapp">WhatsApp</option><option value="call">Call</option>
        </select>
        <input className="v4-input sty-input" value={note} onChange={e => setNote(e.target.value)} placeholder="What happened (the team only)" aria-label="Note" />
        <Button size="sm" disabled={!!busy || !note.trim()} onClick={() => run('note', async () => {
          const r = await supabase.from('stay_events').insert({ stay_id: d.stay.id, kind, body: note.trim() })
          if (!r.error) setNote('')
          return r
        })}>Add</Button>
      </div>
      <Oops error={error} at={['note']} />
      <ol className="sty-log">
        {shown.map(e => (
          <li key={e.id}>
            <small>{when(e.at)}{e.by ? ` · ${d.authors[e.by] ?? ''}` : ''}</small>
            <span><b>{EVENT_WORDS[e.kind] ?? e.kind}</b> {eventLine(e)}</span>
          </li>
        ))}
      </ol>
      {d.events.length > LOG_FIRST && (
        <Button size="sm" variant="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${d.events.length}`}</Button>
      )}
    </section>
  )
}
const LOG_FIRST = 5
