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
import { Md } from './AgreementText'
import type { BookData } from './book-server'
import type { FinishExtras } from './FinishFlow'
import { cardOf, chosenLabel, kindInfos } from './kinds'
import { showPhone } from './PhoneField'
import type { PrivateView } from './private-server'
import { SummaryCard, type SummaryRow } from './SummaryCard'

type Tint = 'green' | 'yellow' | 'blue' | 'violet' | 'red'
interface Look { icon: IconName; tint: Tint; label: string; line: string }

export function StayStatus({ v, book, x, token, viewer = 'visitor', error, cancelling = false, onChange, onCancel, onFinish }: {
  v: PrivateView; book: BookData; x: FinishExtras; token: string
  /** Who's looking: the way into the portal depends on it */
  viewer?: 'visitor' | 'mine' | 'signed-in'
  error: string
  /** "Yes, cancel" was tapped: busy until the cancelled page is in */
  cancelling?: boolean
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
  // The team's deal written on the stay without a total yet (a hand-made work-trade, Sonia's own stay on 29 Nov): the
  // deal is the answer, not the list-price estimate
  const dealOnly = s.total_amount === null && !!s.deal_note?.trim()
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
  // Booked, here or gone: every step is done, "You're coming" too (QA, 29 Nov: step 5 wasn't ticked at You're coming).
  // The list is the page's one progress: the bar above it said the same again
  const now = asked ? 1 : s.stage === 'confirmed' ? 3 : booked || s.stage === 'on_site' || s.stage === 'left' ? 5 : -1

  // Cancelling a paid stay: the stay agreement's own lines on cancelling ("You cancel 30 days or more before…"), read
  // from the second brain, never written here, so the page says what the agreement says
  const cancelRules = (x.agreements.stay?.parts ?? []).flatMap(p => p.sections).filter(sec => /cancel/i.test(sec.title))
    .flatMap(sec => sec.md.split('\n').filter(l => /^\s*[-*]\s/.test(l) && /\byou cancel/i.test(l)).map(l => l.replace(/^\s*[-*]\s+/, '- ')))
  const arriveIn = s.check_in ? Math.max(0, Math.ceil((Date.parse(`${s.check_in}T00:00Z`) - Date.now()) / 86400000)) : null
  // Cancelled after paying: what they paid and, from the same agreement, what becomes of it (credit, or forfeited), with
  // its line on passing credit on (QA re-test, 29 Nov: the cancelled page didn't remind them the deposit becomes credit)
  const cancelled = s.stage === 'not_coming' && s.closed_as !== 'declined'
  const paid = v.payments.filter(p => p.checked_at).reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  const creditRules = (x.agreements.stay?.parts ?? []).flatMap(p => p.sections).filter(sec => /cancel/i.test(sec.title))
    .flatMap(sec => sec.md.split('\n').filter(l => /^\s*[-*]\s/.test(l) && /\byou cancel|^\s*[-*]\s+\**credit\b/i.test(l)).map(l => l.replace(/^\s*[-*]\s+/, '- ')))
  // One way to the account on the page: the card below, never a second Sign in or Join the portal under it. Not once
  // the stay is cancelled (QA re-test, 29 Nov)
  const accountCard = viewer === 'visitor' && !!v.me.email && s.stage !== 'not_coming'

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
    ...(s.total_amount !== null ? [{ icon: 'check-circle' as IconName, label: 'Total', value: `${money(s.total_amount, s.currency)}${x.vat ? `, ${x.vat}` : ''}${s.deal_note ? ` · ${s.deal_note}` : ''}` }] : []),
    ...(booker && v.phone ? [{ icon: 'phone' as IconName, label: noWa ? 'Phone (no WhatsApp)' : 'WhatsApp', value: showPhone(v.phone) }] : []),
    ...(booker && (s.answers.about || s.answers.what_brings_you) ? [{ icon: 'chat' as IconName, label: 'About you', value: [s.answers.about, s.answers.what_brings_you].filter(Boolean).join(' · ') }] : []),
    // Last and across the card, whole
    ...(dealOnly ? [{ icon: 'handshake' as IconName, label: 'Your deal', value: s.deal_note!.trim(), full: true }] : []),
  ]

  return (
    <div className="sb sb--flow sb--split rs">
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
              {journey.map((label, i) => <li key={i} className={i < now ? 'done' : i === now ? 'now' : undefined}><i>{i < now ? <Icon name="check" size={14} /> : i + 1}</i>{label}</li>)}
            </ol>
          )}
        </div>
        <div className="sb-content">
          {/* Choose a password first, in every state, for anyone on the stay with an email (decision: every booker gets an
              account; Sonia, 29 Nov: "let's go with the proposal") */}
          {/* A guest (the booking's "Continue as a guest") sees it closed: "Keep visiting as a guest, or Create your account".
              With their account (Create account in the booking, confirmed by opening this link): sign in */}
          {accountCard && (x.hasAccount
            ? <AccountBox token={token} email={v.me.email} first ready />
            : <AccountBox token={token} email={v.me.email} first={!(v.me.is_booker && s.answers.account === 'guest')} />)}
          {cancelled && booker && paid > 0 && (
            <div className="rs-note rs-note--doc">
              <p><Icon name="alert" size={16} /> You paid {money(paid, s.currency)}{x.vat ? ` (${x.vat})` : ''}. {creditRules.length ? 'From your stay agreement:' : 'The team will write to you about it.'}</p>
              {creditRules.length > 0 && <Md md={creditRules.join('\n')} />}
            </div>
          )}
          {payRest && <p className="rs-note"><Icon name="alert" size={16} /> {money(x.due, s.currency)} still to pay{x.vat ? ` (${x.vat})` : ''}{x.extras > 0 ? ` (with ${money(x.extras, s.currency)} for ${extrasWord(v.charges)})` : ''}, before you arrive. In the payment&apos;s reference, write your full name ({s.ref} first).</p>}
          <SummaryCard photo={photo} eyebrow={s.nothing_free && !room ? 'What you would like' : 'Your place'}
            title={room ? (s.total_amount !== null || dealOnly ? room.name : chosenLabel(room, book.rooms)) : s.nothing_free ? `Nothing available: ${s.wish ?? ''}` : 'To be agreed'}
            sub={s.total_amount !== null ? `${money(s.total_amount, s.currency)} for ${nightsWord}${x.vat ? `, ${x.vat}` : ''}` : dealOnly ? `${nightsWord} · agreed with the team` : est ? `About ${fmtMoney(Math.round(est.total))} for ${nightsWord}${est.workTrade ? ` (${est.workTrade.dorm ? 'the dorm bed for your hours' : `${fmtMoney(Math.round(est.workTrade.credit))} off for your hours`}, food ${fmtMoney(est.workTrade.perDay)} a day)` : est.hoursOff ? ` (${fmtMoney(Math.round(est.hoursOff.amount))} off for ${est.hoursOff.hours} hours a week)` : ''}${x.vat ? `, ${x.vat}` : ''} · an estimate` : null}
            rows={rows} />
          {(booked || s.stage === 'on_site' || (s.stage === 'confirmed' && x.waiting)) && booker && (
            <div className="rs-extra"><KeepPosted token={token} initial={!!s.answers.keep_posted} /></div>
          )}
          {/* Nothing to do now: where to go next (Sonia, 28 Nov: "how do i explore the portal") */}
          {!mustAct && (viewer === 'visitor' ? (
            <div className="rs-go">
              <div className="rs-go__btns">
                <a className="sb-go" href="/about" target="_blank" rel="noopener"><Icon name="compass" size={16} /> Explore the portal</a>
                {/* With the account card above, a second Sign in or Join the portal here said the same twice (QA re-test,
                    29 Nov); with their account, Join the portal said the opposite of "Your account is ready" (QA, 29 Nov) */}
                {!accountCard && (x.hasAccount
                  ? <a className="rs-go__soft" href="/auth/login"><Icon name="key" size={16} /> Sign in</a>
                  : <a className="rs-go__soft" href="/join" target="_blank" rel="noopener"><Icon name="users" size={16} /> Join the portal</a>)}
              </div>
              {x.hasAccount
                ? !accountCard && <p className="rs-go__line"><Icon name="key" size={14} /> Sign in to come back to your stay, or keep this link.</p>
                : <p className="rs-go__line"><Icon name="link" size={14} /> Keep this link: it&apos;s how you come back to your stay until you choose a password.</p>}
            </div>
          ) : (
            <div className="rs-go">
              <div className="rs-go__btns"><a className="sb-go" href="/dashboard"><Icon name="home" size={16} /> Go back to the portal</a></div>
              {viewer === 'mine' && <p className="rs-go__line">You can see your stay in your Dashboard, under Your stay.</p>}
            </div>
          ))}
        </div>
      </div>
      {/* Cancel asks first, in words that say what happens to the money (QA, 29 Nov: it was a tiny line in the bar) */}
      {asking && canCancel && (
        <div className="rs-cancel" role="alertdialog" aria-labelledby="rs-cancel-title">
          <p className="rs-cancel__title" id="rs-cancel-title">{asked ? 'Cancel your request?' : 'Cancel your stay?'}</p>
          {booked || x.waiting
            ? <>
                {cancelRules.length > 0
                  ? <>
                      <p>What happens to what you paid, from your stay agreement{arriveIn !== null ? ` (you arrive in ${arriveIn} ${arriveIn === 1 ? 'day' : 'days'})` : ''}:</p>
                      <Md md={cancelRules.join('\n')} />
                    </>
                  : <p>The team will write to you about what you paid.</p>}
              </>
            : <p>{asked ? 'Nothing has been paid, so nothing is lost.' : `Nothing has been paid yet, so nothing is lost. Your ${room ? 'room' : 'place'} goes back to others.`}</p>}
          <div className="rs-cancel__btns">
            <button type="button" className="sb-go" disabled={cancelling} onClick={() => setAsking(false)}>Keep {asked ? 'my request' : 'my stay'}</button>
            {/* Busy until the cancelled page is in: about 5 s with nothing changing, so guests tapped twice (QA re-test, 29 Nov) */}
            <button type="button" className="rs-cancel__yes" disabled={cancelling} aria-busy={cancelling} onClick={onCancel}>{cancelling ? 'Cancelling…' : 'Yes, cancel'}</button>
          </div>
        </div>
      )}
      {error && <p className="sb-error" role="alert">{error}</p>}
      {(main || canCancel) && !asking && (
        <div className="sb-bar">
          {/* Once cancelled the page refreshes in place: the question goes with the stay's Cancel (seen live) */}
          {canCancel ? <button type="button" className="sb-back" onClick={() => setAsking(true)}>Cancel<span className="rs-long"> this {asked ? 'request' : 'stay'}</span></button> : <span />}
          {main && (main.href
            ? <a className="sb-go" href={main.href}><Icon name={main.icon} size={16} /><span>{main.label}</span></a>
            : <button type="button" className="sb-go" onClick={main.onClick}>{main.icon !== 'right' && <Icon name={main.icon} size={16} />}<span>{main.label}</span>{main.icon === 'right' && <Icon name="right" size={16} />}</button>)}
        </div>
      )}
    </div>
  )
}

/** "food", "food and laundry", "extras": what the guest's extra charges are for, in a few words */
function extrasWord(charges: PrivateView['charges']): string {
  const kinds = [...new Set(charges.map(c => c.kind))]
  return kinds.length && !kinds.includes('other') ? kinds.join(' and ') : 'extras'
}
