'use client'

/**
 * The guest's private page, in every state they can land on (Sonia, 28 Nov: "it should be uniform to the more nice
 * visual design to confirm info"; the coordinator's live test: the confirmed state still had the old plain look): the
 * wizard's look, the summary card of Check and send (SummaryCard), the reference with Copy, where the stay is in the
 * journey, and **one** clear main action in the bar: Change your request · Finish booking by <date> · Pay the rest ·
 * Ask for other dates. With nothing to do, a way into the portal (Explore, or Go back). Finish booking itself is
 * FinishFlow (opened from here by onFinish), untouched.
 */
import { useState } from 'react'
import { Icon, type IconName } from '@/core/components/v4'
import { COMMUNITY_NAME } from '@/core/lib/instance'
import { fmtMoney } from '@/modules/m15-bookings/lib/pricing'
import { stayPrice } from '../lib/work-trade'
import { dates, day, fullName, money } from '../lib/show'
import { EARLY } from '../lib/stages'
import { AccountBox, KeepPosted } from './AccountBox'
import type { BookData } from './book-server'
import type { FinishExtras } from './FinishFlow'
import { cardOf, chosenLabel, kindInfos } from './kinds'
import { showPhone } from './PhoneField'
import type { PrivateView } from './private-server'
import { SummaryCard, type SummaryRow } from './SummaryCard'

type Tint = 'green' | 'yellow' | 'blue' | 'violet' | 'red'
interface Look { icon: IconName; tint: Tint; label: string; line: string }

export function StayStatus({ v, book, x, token, viewer = 'visitor', error, onChange, onCancel, onFinish }: {
  v: PrivateView; book: BookData; x: FinishExtras; token: string
  /** Who's looking: the way into the portal depends on it */
  viewer?: 'visitor' | 'mine' | 'signed-in'
  error: string
  onChange: () => void; onCancel: () => void
  /** Open Finish booking: the whole of it, or only paying the rest */
  onFinish: (what: 'all' | 'balance') => void
}) {
  const s = v.stay
  const [copied, setCopied] = useState(false)
  const [asking, setAsking] = useState(false)
  const booker = v.me.is_booker
  const noWa = s.answers.no_whatsapp === true
  const asked = EARLY.includes(s.stage) || s.stage === 'waiting_list'
  const booked = ['deposit_paid', 'fully_paid', 'arriving'].includes(s.stage)
  const canChange = booker && asked
  const canCancel = booker && !['on_site', 'left', 'not_coming'].includes(s.stage)

  // The place, its photo and the estimate (the agreed total once there is one)
  const room = book.rooms.find(r => r.id === s.item_id) ?? null
  const card = room ? cardOf(kindInfos(book.rooms), room.id) : undefined
  const photo = (card as { photo?: string | null } | undefined)?.photo ?? room?.photo ?? null
  const adults = v.people.filter(p => !p.is_child).length || 1
  // With 20+ hours a week: the dorm bed for the hours, food a day (lib/work-trade.ts)
  const est = stayPrice(room, book.rooms, adults, s.check_in, s.check_out, s.hours_per_week)
  const nights = s.check_in && s.check_out ? Math.round((Date.parse(`${s.check_out}T00:00Z`) - Date.parse(`${s.check_in}T00:00Z`)) / 86400000) : 0
  const nightsWord = `${nights} ${nights === 1 ? 'night' : 'nights'}`

  // Where it is, in guest words (the same phases as Your stay's tag)
  const look: Look = (() => {
    switch (s.stage) {
      case 'lead': case 'new': case 'talking': case 'call_booked':
        return { icon: 'check', tint: 'green', label: 'Request sent', line: `We're reading it and will ${noWa ? 'call or text you' : 'reach out on WhatsApp'} within 48 hours. You can change it until we answer.` }
      case 'waiting_list': return { icon: 'clock', tint: 'yellow', label: 'On the waiting list', line: "We'll write when something that fits becomes available. You can change your request until then." }
      case 'confirmed': return x.waiting
        ? { icon: 'check', tint: 'green', label: 'Almost booked', line: "We'll confirm as soon as we see your payment. We're excited to have you." }
        : { icon: 'key', tint: 'blue', label: 'Confirmed', line: `Your room is held until ${day(s.hold_until)}. Check your answers, agree to our agreements and pay ${s.agreed_at ? 'the deposit ' : ''}to keep it: a few minutes.` }
      case 'deposit_paid': case 'fully_paid': case 'arriving':
        return { icon: 'party', tint: 'green', label: "You're coming!", line: `We can't wait to have you, ${dates(s.check_in, s.check_out)}.` }
      case 'on_site': return { icon: 'home', tint: 'green', label: "You're here", line: 'Welcome. Ask the team if you need anything.' }
      case 'left': return { icon: 'heart', tint: 'violet', label: 'Thank you for staying', line: 'We hope to see you again.' }
      default: return s.closed_as === 'declined'
        ? { icon: 'x', tint: 'red', label: "We can't host this stay", line: 'You can ask again for other dates any time.' }
        : { icon: 'x', tint: 'red', label: 'Cancelled', line: 'This stay was cancelled. You can ask again for other dates any time.' }
    }
  })()

  // The journey: request → reply → confirm → finish booking → the stay; where it is now
  const journey = [
    'Request sent',
    s.stage === 'waiting_list' ? 'We write when a place fits' : noWa ? 'We call or text you' : 'We reply on WhatsApp',
    'We confirm your stay',
    s.stage === 'confirmed' && x.waiting ? 'We check your payment' : 'You finish booking',
    s.stage === 'on_site' ? "You're here" : s.stage === 'left' ? 'Your stay' : "You're coming",
  ]
  const now = asked ? 1 : s.stage === 'confirmed' ? 3 : booked || s.stage === 'on_site' ? 4 : s.stage === 'left' ? 5 : -1

  // One main action
  const payRest = booker && booked && x.due > 0 && !x.waiting
  const finish = booker && s.stage === 'confirmed' && !x.waiting
  const main: { label: React.ReactNode; icon: IconName; onClick?: () => void; href?: string } | null =
    finish ? { label: s.agreed_at ? 'Go on with payment' : <>Finish booking<span className="rs-long"> by {day(s.hold_until)}</span></>, icon: 'right', onClick: () => onFinish('all') }
    : payRest ? { label: <>Pay the rest<span className="rs-long"> · {money(x.due, s.currency)}</span></>, icon: 'right', onClick: () => onFinish('balance') }
    : canChange ? { label: <>Change<span className="rs-long"> your request</span></>, icon: 'pencil', onClick: onChange }
    : s.stage === 'not_coming' ? { label: 'Ask for other dates', icon: 'calendar', href: '/book' }
    : null
  // Something to do: the main action alone, no way into the portal competing with it
  const mustAct = finish || payRest || s.stage === 'not_coming'

  const rows: SummaryRow[] = [
    { icon: 'calendar', label: 'Dates', value: `${dates(s.check_in, s.check_out)}${nights ? ` · ${nightsWord}` : ''}` },
    { icon: 'users', label: 'Coming', value: v.people.map(p => (p.is_child ? `${p.first_name} (${p.age})` : fullName(p))).join(', ') },
    { icon: 'hand', label: 'Work-trade', value: s.hours_per_week ? `${s.hours_per_week} hours a week${s.skills.length ? `: ${s.skills.join(', ')}` : ''}` : 'Not this time' },
    ...(s.total_amount !== null ? [{ icon: 'check-circle' as IconName, label: 'Total', value: `${money(s.total_amount, s.currency)}${s.deal_note ? ` · ${s.deal_note}` : ''}` }] : []),
    ...(booker && v.phone ? [{ icon: 'phone' as IconName, label: noWa ? 'Phone (no WhatsApp)' : 'WhatsApp', value: showPhone(v.phone) }] : []),
    ...(booker && (s.answers.about || s.answers.what_brings_you) ? [{ icon: 'chat' as IconName, label: 'About you', value: [s.answers.about, s.answers.what_brings_you].filter(Boolean).join(' · ') }] : []),
  ]

  return (
    <div className="sb sb--flow sb--split rs">
      <div className="sb-progress sb-progress--steps" aria-hidden="true">{journey.map((_, i) => <i key={i} className={i < now || now === 5 ? 'on' : undefined} />)}</div>
      <div className="sb-body">
        <div className="sb-intro">
          <div className="sb-head">
            <span className={`sb-badge sb-badge--${look.tint}`}><Icon name={look.icon} size={20} /></span>
            <span className="sb-step">{look.label}</span>
          </div>
          <h1 className="sb-title">{booker ? 'Your stay at ' : `Your stay with ${v.people.find(p => p.is_booker)?.first_name ?? 'friends'} at `}{COMMUNITY_NAME}</h1>
          <p className="sb-help">{look.line}</p>
          <div className="rs-ref">
            <span><small>Your reference</small><b>{s.ref}</b></span>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(s.ref); setCopied(true); setTimeout(() => setCopied(false), 1800) }}>
              <Icon name={copied ? 'check' : 'file'} size={16} /> {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {now >= 0 && (
            <ol className="rs-next" aria-label="Where your stay is">
              {journey.map((label, i) => <li key={i} className={i < now || now === 5 ? 'done' : i === now ? 'now' : undefined}><i>{i < now || now === 5 ? <Icon name="check" size={14} /> : i + 1}</i>{label}</li>)}
            </ol>
          )}
        </div>
        <div className="sb-content">
          {payRest && <p className="rs-note"><Icon name="alert" size={16} /> {money(x.due, s.currency)} still to pay, before you arrive. Use the reference {s.ref}.</p>}
          <SummaryCard photo={photo} eyebrow={s.nothing_free && !room ? 'What you would like' : 'Your place'}
            title={room ? (s.total_amount !== null ? room.name : chosenLabel(room, book.rooms)) : s.nothing_free ? `Nothing available: ${s.wish ?? ''}` : 'To be agreed'}
            sub={s.total_amount !== null ? `${money(s.total_amount, s.currency)} for ${nightsWord}` : est ? `About ${fmtMoney(Math.round(est.total))} for ${nightsWord}${est.workTrade ? ` (${est.workTrade.dorm ? 'the dorm bed for your hours' : `${fmtMoney(Math.round(est.workTrade.credit))} off for your hours`}, food ${fmtMoney(est.workTrade.perDay)} a day)` : ''} · an estimate` : null}
            rows={rows} />
          {(booked || s.stage === 'on_site' || (s.stage === 'confirmed' && x.waiting)) && (booker || (!x.hasAccount && v.me.email)) && (
            <div className="rs-extra">
              {booker && <KeepPosted token={token} initial={!!s.answers.keep_posted} />}
              {!x.hasAccount && v.me.email && <AccountBox token={token} email={v.me.email} open={!!s.answers.want_account && booker} />}
            </div>
          )}
          {/* Nothing to do now: where to go next (Sonia, 28 Nov: "how do i explore the portal") */}
          {!mustAct && (viewer === 'visitor' ? (
            <div className="rs-go">
              <div className="rs-go__btns">
                <a className="sb-go" href="/about" target="_blank" rel="noopener"><Icon name="compass" size={16} /> Explore the portal</a>
                <a className="rs-go__soft" href="/join" target="_blank" rel="noopener"><Icon name="users" size={16} /> Join the portal</a>
              </div>
              <p className="rs-go__line"><Icon name="link" size={14} /> Keep this link: it&apos;s how you come back to your stay.</p>
            </div>
          ) : (
            <div className="rs-go">
              <div className="rs-go__btns"><a className="sb-go" href="/dashboard"><Icon name="home" size={16} /> Go back to the portal</a></div>
              {viewer === 'mine' && <p className="rs-go__line">You can see your stay in your Dashboard, under Your stay.</p>}
            </div>
          ))}
        </div>
      </div>
      {error && <p className="sb-error" role="alert">{error}</p>}
      {(main || canCancel) && (
        <div className="sb-bar">
          {/* Once cancelled the page refreshes in place: the question goes with the stay's Cancel (seen live) */}
          {asking && canCancel
            ? <span className="rs-ask">{asked ? 'Cancel your request?' : 'Cancel your stay? The team will write to you about any payment.'} <button type="button" className="sb-back" onClick={onCancel}>Yes, cancel</button> <button type="button" className="sb-back" onClick={() => setAsking(false)}>Keep it</button></span>
            : canCancel ? <button type="button" className="sb-back" onClick={() => setAsking(true)}>Cancel<span className="rs-long"> this {asked ? 'request' : 'stay'}</span></button> : <span />}
          {main && (main.href
            ? <a className="sb-go" href={main.href}><Icon name={main.icon} size={16} /><span>{main.label}</span></a>
            : <button type="button" className="sb-go" onClick={main.onClick}>{main.icon !== 'right' && <Icon name={main.icon} size={16} />}<span>{main.label}</span>{main.icon === 'right' && <Icon name="right" size={16} />}</button>)}
        </div>
      )}
    </div>
  )
}
