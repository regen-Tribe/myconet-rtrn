'use client'

/**
 * Finish booking (proposal module A, after an admin said yes), on the private link: check your answers (and "Create
 * your Protopia Portal account?"), "Your stay" (the stay agreement's summary filled in: room, dates, hours, money; or
 * "Changes wanted"), "How we live here" (the values as cards, then the Community Agreements), "Your stay agreement"
 * (its terms, then one "I agree" for both, before any payment; Sonia, 28 Nov), the payment (deposit or the whole stay, and one "Pay with Wise" button to the Wise link an admin
 * made for this stay; without one, the account details with copy buttons), "I paid" with an optional screenshot, then
 * "Almost booked!". One screen each, phone first. Payment is checked by hand: an admin taps Checked.
 */
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@/core/components/v4'
import { COMMUNITY_NAME } from '@/core/lib/instance'
import { dates, day, money } from '../lib/show'
import type { StaySettings } from '../lib/config'
import type { PrivateView } from './private-server'
import { AccountBox, KeepPosted } from './AccountBox'
import { DocHead, Folds, Md, ValueCards } from './AgreementText'
import { PhoneField } from './PhoneField'
import type { Agreements } from '../lib/agreements'

type Step = 'answers' | 'stay' | 'live' | 'terms' | 'pay' | 'paid' | 'almost'

export interface FinishExtras {
  settings: Pick<StaySettings, 'wise' | 'agreements'> | null
  values: { title: string; description: string | null }[]
  /** The Community Agreements and the stay agreement from the second brain, the second filled for this stay */
  agreements: Agreements
  hasAccount: boolean
  /** What is still to pay after checked payments */
  due: number
  /** A payment said "I paid" and not yet checked */
  waiting: boolean
}

export function FinishFlow({ v, token, x, balance = false, onClose }: { v: PrivateView; token: string; x: FinishExtras; balance?: boolean; onClose: () => void }) {
  const router = useRouter()
  const s = v.stay
  const fin = s.answers.finish ?? {}
  const ca = x.agreements.community, contract = x.agreements.stay
  const steps: Step[] = useMemo(() => balance ? ['pay', 'paid', 'almost'] : ['answers', 'stay', 'live', ...(contract ? ['terms' as Step] : []), 'pay', 'paid', 'almost'], [balance, contract])
  // The last reading screen carries the one "I agree"
  const agreeAt: Step = contract ? 'terms' : 'live'
  const stayChecked = !!fin.room_at && (!s.hours_per_week || !!fin.hours_at)
  const first = balance ? 0 : x.waiting ? steps.indexOf('almost') : s.agreed_at ? steps.indexOf('pay')
    : steps.findIndex(k => (k === 'answers' && !fin.answers_at) || (k === 'stay' && !stayChecked) || k === 'live')
  const [i, setI] = useState(Math.max(0, first))
  const step = steps[i]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [about, setAbout] = useState(s.answers.about ?? '')
  const [brings, setBrings] = useState(s.answers.what_brings_you ?? '')
  const [phone, setPhone] = useState(v.phone ?? '')
  const [noWa, setNoWa] = useState(s.answers.no_whatsapp === true)
  const [wantAccount, setWantAccount] = useState(!!s.answers.want_account)
  const [change, setChange] = useState<'' | 'stay'>('')
  const [note, setNote] = useState('')
  const [told, setTold] = useState(false)
  const [agree, setAgree] = useState(!!s.agreed_at)
  const deposit = Number(s.deposit_amount ?? 0), total = Number(s.total_amount ?? 0)
  const [kind, setKind] = useState<'deposit' | 'full' | 'balance'>(balance ? 'balance' : 'deposit')
  const amount = kind === 'deposit' ? deposit : kind === 'full' ? total : x.due
  // The Wise link an admin made for this payment (a link carries its amount): the deposit's, or the balance's.
  // The whole stay, or a balance with no link of its own, is paid with the account details
  const wiseLink = (kind === 'deposit' ? s.pay_link : kind === 'balance' ? s.balance_link : null) || ''
  const [file, setFile] = useState<File | null>(null)
  const [copied, setCopied] = useState('')
  const ready = !!x.settings?.wise.details.some(d => d.value.trim())
  const [opened, setOpened] = useState(false)
  // Each step starts at its top (the reading screens are long)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { body.current?.scrollTo(0, 0) }, [i])

  async function post(body: Record<string, unknown>) {
    const res = await fetch(`/api/stays/link/${token}/finish`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const out = await res.json().catch(() => ({})) as { error?: string; told?: boolean }
    if (!res.ok) throw new Error(out.error ?? 'Something went wrong. Please try again.')
    return out
  }

  async function next() {
    setError(''); setBusy(true)
    try {
      if (step === 'answers') await post({ action: 'answers', about, whatBrings: brings, phone, noWhatsapp: noWa, wantAccount })
      if (step === 'stay' && change === 'stay') {
        await post({ action: 'stay', ok: false, note }); setTold(true); setBusy(false); return
      }
      if (step === 'stay') await post({ action: 'stay', ok: true })
      if (step === agreeAt) { if (!agree) throw new Error('Tick "I agree" to go on.'); if (!s.agreed_at) await post({ action: 'agree' }) }
      if (step === 'paid') {
        const f = new FormData(); f.set('kind', kind); if (file) f.set('screenshot', file)
        const res = await fetch(`/api/stays/link/${token}/paid`, { method: 'POST', body: f })
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not send it. Please try again.')
      }
      if (step === 'almost') { onClose(); router.refresh(); return }
      setI(i + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // What to write in Wise's reference: their full name (Sonia, 29 Nov: easy to remember), after the stay's code when
  // they copy it, so a reference cut short by the bank still keeps the code
  const payRef = [s.ref, v.me.first_name, v.me.last_name].filter(Boolean).join(' ')
  const copy = (label: string, value: string) => { void navigator.clipboard?.writeText(value); setCopied(label); setTimeout(() => setCopied(''), 1500) }

  const title: Record<Step, string> = {
    answers: 'Check your answers', stay: 'Your stay', live: 'How we live here', terms: 'Your stay agreement',
    pay: balance ? 'Pay the rest of your stay' : 'Payment', paid: 'I paid', almost: 'Almost booked!',
  }
  const help: Record<Step, string> = {
    answers: 'Change anything that has moved on.',
    stay: 'What we said yes to. If something is off, tell us before you go on.',
    live: contract ? 'Our values and the Community Agreements. Read them once for this stay.' : 'Read them once for this stay, then agree.',
    terms: 'The terms of your stay. Then one "I agree" for both.',
    pay: 'In the payment\'s reference, write your full name, so we can find it.',
    paid: 'Add a screenshot if you like: it helps us find it.',
    almost: "You'll receive your confirmation soon. We're excited to have you.",
  }
  const main: Record<Step, string> = {
    answers: 'Continue', stay: change === 'stay' ? 'Send to the team' : 'Yes, that\'s right',
    live: agreeAt === 'live' ? 'I agree, continue' : 'Next', terms: 'I agree, go to payment', pay: 'I paid', paid: 'Send', almost: 'Back to your stay',
  }

  return (
    <div className="sb sb--finish">
      <div className="sb-progress" aria-hidden="true"><span style={{ width: `${((i + 1) / steps.length) * 100}%` }} /></div>
      <div className="sb-body" ref={body}>
        <h1 className="sb-title">{title[step]}</h1>
        <p className="sb-help">{help[step]}</p>

        {step === 'answers' && (
          <div className="sb-fields">
            {/* Labelled as in the booking wizard: each box says what it's for even when it's filled in */}
            <div className="sb-about">
              <label className="sb-q" htmlFor="fin-about"><span className="sb-ask">What are you up to in this world?</span></label>
              <textarea id="fin-about" className="v4-input" rows={2} value={about} onChange={e => setAbout(e.target.value)} maxLength={1000} placeholder="What you're doing in this life" />
              <label className="sb-q" htmlFor="fin-brings"><span className="sb-ask">What brings you to {COMMUNITY_NAME}?</span></label>
              <textarea id="fin-brings" className="v4-input" rows={2} value={brings} onChange={e => setBrings(e.target.value)} maxLength={1000} placeholder="A line or two" />
              {/* The same country-code picker and "no WhatsApp" box as the booking wizard's step 6 */}
              <div className="sb-q"><span className="sb-ask">{noWa ? 'Your phone number' : 'Your WhatsApp'}</span></div>
              <PhoneField value={phone} onChange={setPhone} label={noWa ? 'Phone number' : 'WhatsApp number'} />
              <label className="sb-nowa"><input type="checkbox" checked={noWa} onChange={e => setNoWa(e.target.checked)} /> I don&apos;t have WhatsApp. This is my phone number</label>
            </div>
            {!x.hasAccount && <label className="sb-tick"><input type="checkbox" checked={wantAccount} onChange={e => setWantAccount(e.target.checked)} /> Create your {COMMUNITY_NAME} Portal account?</label>}
          </div>
        )}

        {step === 'stay' && (
          <div className="sb-fields">
            {contract?.parts[0]
              ? <Folds parts={[{ title: '', sections: contract.parts[0].sections }]} />
              : <div className="sb-check">
                  <Fact label="Room" value={v.roomName ?? 'To be agreed'} /><Fact label="Dates" value={dates(s.check_in, s.check_out)} />
                  {!!s.hours_per_week && <Fact label="Hours" value={`${s.hours_per_week} a week${s.skills.length ? `: ${s.skills.join(', ')}` : ''}`} />}
                  <Fact label="Total" value={money(s.total_amount, s.currency)} />
                </div>}
            {s.deal_note && <div className="sb-check"><Fact label="What follows" value={s.deal_note} /></div>}
            {told ? <p className="sb-note"><Icon name="check" size={14} /> Sent. The team will write to you on WhatsApp; your room stays held.</p>
              : change === 'stay'
                ? <textarea className="v4-input" rows={2} value={note} onChange={e => setNote(e.target.value)} maxLength={500} placeholder="What would you like to change: the room, the dates, the hours?" aria-label="What would you like to change?" />
                : <button type="button" className="sp-quiet" onClick={() => setChange('stay')}>Changes wanted</button>}
          </div>
        )}

        {step === 'live' && (
          <div className="sb-fields">
            {x.values.length > 0 && <>
              <p className="ag-kicker">Our values</p>
              <ValueCards values={x.values} />
            </>}
            {ca
              ? <>
                  <DocHead doc={ca} />
                  {ca.intro && <div className="ag-intro"><Md md={ca.intro} /></div>}
                  {/* The values are the cards above: the note's own list of them isn't repeated */}
                  <Folds parts={ca.parts.map(p => ({ ...p, sections: x.values.length ? p.sections.filter(sec => !/\bvalues\b/i.test(sec.title)) : p.sections })).filter(p => p.sections.length)} />
                </>
              : x.settings?.agreements.url
                ? <a className="sb-doc" href={x.settings.agreements.url} target="_blank" rel="noopener"><Icon name="file" size={18} /> Read the {x.settings.agreements.title} <Icon name="external" size={14} /></a>
                : <p className="sb-note">The {x.settings?.agreements.title ?? 'Community Agreements'} are being written; the team goes through them with you on arrival.</p>}
            {agreeAt === 'live' && <label className="sb-tick"><input type="checkbox" checked={agree} disabled={!!s.agreed_at} onChange={e => setAgree(e.target.checked)} /> I agree to honor these values and the {x.settings?.agreements.title ?? 'Community Agreements'}</label>}
          </div>
        )}

        {step === 'terms' && contract && (
          <div className="sb-fields">
            <DocHead doc={contract} label="" />
            <Folds parts={contract.parts.slice(1)} />
            <label className="sb-tick ag-tick">
              <input type="checkbox" checked={agree} disabled={!!s.agreed_at} onChange={e => setAgree(e.target.checked)} />
              <span>I&apos;ve read the {ca?.title || x.settings?.agreements.title || 'Community Agreements'}{ca?.version ? ` (version ${ca.version})` : ''} and my stay agreement{contract.version ? ` (version ${contract.version})` : ''}, and I agree to both.</span>
            </label>
          </div>
        )}

        {step === 'pay' && (
          <div className="sb-fields">
            {!balance && (
              <div className="sb-row">
                <button type="button" className={`sb-chip${kind === 'deposit' ? ' on' : ''}`} aria-pressed={kind === 'deposit'} onClick={() => setKind('deposit')}>Deposit {money(deposit, s.currency)}</button>
                <button type="button" className={`sb-chip${kind === 'full' ? ' on' : ''}`} aria-pressed={kind === 'full'} onClick={() => setKind('full')}>Whole stay {money(total, s.currency)}</button>
              </div>
            )}
            {kind === 'deposit' && !balance && <p className="sb-note">The rest, {money(total - deposit, s.currency)}, is due when you arrive.</p>}
            <div className="sb-check">
              <CopyLine label="Amount" value={money(amount, s.currency)} copied={copied} onCopy={copy} />
              <CopyLine label="Reference" value={payRef} copied={copied} onCopy={copy} />
              {!wiseLink && ready && x.settings!.wise.details.filter(d => d.value.trim()).map(d => <CopyLine key={d.label} label={d.label} value={d.value} copied={copied} onCopy={copy} />)}
            </div>
            {wiseLink
              ? <p className="sb-note">{opened ? 'Paid in Wise? Come back and tap "I paid".' : 'Wise opens in a new tab. Pay there, then come back here.'}</p>
              : !ready && <p className="sb-note">We&apos;ll send you the payment details on WhatsApp.</p>}
          </div>
        )}

        {step === 'paid' && (
          <div className="sb-fields">
            <div className="sb-check"><Fact label="You paid" value={`${money(amount, s.currency)} with the reference ${payRef}`} /></div>
            <label className="sb-file">
              <Icon name="image" size={18} /> {file ? file.name : 'Add a screenshot (optional)'}
              <input type="file" accept="image/*,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </div>
        )}

        {step === 'almost' && (
          <div className="sb-fields">
            <KeepPosted token={token} initial={!!s.answers.keep_posted} />
            {!x.hasAccount && <AccountBox token={token} email={v.me.email} open={!!s.answers.want_account || wantAccount} />}
          </div>
        )}
      </div>

      {error && <p className="sb-error" role="alert">{error}</p>}
      <div className="sb-bar">
        {i > 0 && step !== 'almost' ? <button type="button" className="sb-back" onClick={() => { setError(''); setChange(''); setTold(false); setI(i - 1) }}>Back</button>
          : <button type="button" className="sb-back" onClick={onClose}>{step === 'almost' ? '' : 'Later'}</button>}
        {told ? <button type="button" className="sb-go" onClick={onClose}>Done</button>
          : step === 'pay' && wiseLink && !opened ? <a className="sb-go" href={wiseLink} target="_blank" rel="noopener" onClick={() => setOpened(true)}>Pay with Wise</a>
          : <button type="button" className="sb-go" disabled={busy || (step === 'pay' && amount <= 0)} onClick={next}>{busy ? 'One moment…' : main[step]}</button>}
      </div>
    </div>
  )
}

function Fact({ label, value, more }: { label: string; value: string; more?: string | null }) {
  return <div className="sb-line"><span>{label && <small>{label}</small>}<b>{value}</b>{more && <em>{more}</em>}</span></div>
}

function CopyLine({ label, value, copied, onCopy }: { label: string; value: string; copied: string; onCopy: (l: string, v: string) => void }) {
  return (
    <div className="sb-line">
      <span><small>{label}</small><b>{value}</b></span>
      <button type="button" onClick={() => onCopy(label, value)} aria-label={`Copy ${label}`}>{copied === label ? 'Copied' : 'Copy'}</button>
    </div>
  )
}

/** "You're coming!" and the dates, for the private page once the payment is checked */
export function ComingNote({ v }: { v: PrivateView }) {
  return <p className="sb-note">Arriving {day(v.stay.check_in)}. 48 hours before, we&apos;ll ask a few last details.</p>
}
