'use client'

import { useState } from 'react'
import { Icon } from '@/core/components/v4'
import { COMMUNITY_NAME } from '@/core/lib/instance'

/** "Keep me posted": news and events by email. Saved as they tick it */
export function KeepPosted({ token, initial }: { token: string; initial: boolean }) {
  const [on, setOn] = useState(initial)
  async function toggle(next: boolean) {
    setOn(next)
    const res = await fetch(`/api/stays/link/${token}/finish`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'posted', on: next }) })
    if (!res.ok) setOn(!next)
  }
  return <label className="sb-tick"><input type="checkbox" checked={on} onChange={e => toggle(e.target.checked)} /> Keep me posted: news and events by email</label>
}

/**
 * "Create your Protopia Portal account", or keep visiting as a guest. Name and email are already there: only a
 * password. Never pushed: closed until they open it (or ticked it earlier on Finish booking).
 */
export function AccountBox({ token, email, open: startOpen = false, first = false, ready = false }: {
  token: string; email: string | null; open?: boolean
  /** They have their account already (made with the booking, then confirmed by opening the link): the card says sign in */
  ready?: boolean
  /** The private page's first card, in every state (Sonia, 29 Nov: "we have no way of people coming back to their
   *  request because they never set a password"): open, with why, never behind "Keep visiting as a guest" */
  first?: boolean
}) {
  const [open, setOpen] = useState(startOpen)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<'' | 'made' | 'exists'>(ready ? 'made' : '')
  async function make() {
    if (password.length < 8) return setError('At least 8 characters.')
    setBusy(true); setError('')
    const res = await fetch(`/api/stays/link/${token}/account`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
    const out = await res.json().catch(() => ({})) as { error?: string; exists?: boolean }
    setBusy(false)
    if (!res.ok) return setError(out.error ?? 'Please try again.')
    setDone(out.exists ? 'exists' : 'made')
  }
  if (first) return (
    <div className="sb-pass">
      <span className={`sb-badge sb-badge--${done ? 'green' : 'blue'}`}><Icon name={done ? 'check' : 'key'} size={20} /></span>
      {done ? <span className="sb-pass__txt">
        <b>{done === 'made' ? 'Your account is ready' : 'You already have an account'}</b>
        <small>Next time, sign in with {email} and your password: your stay and your profile are there.</small>
        <a className="sb-chip sb-go--sm" href="/auth/login">Sign in</a>
      </span> : <span className="sb-pass__txt">
        <b>Choose a password</b>
        <small>So you can come back to your stay and your profile any time: sign in with <span className="sb-pass__mail">{email}</span>. 8 characters or more.</small>
        <span className="sb-pass__row">
          <input className="v4-input" type="password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void make() }} autoComplete="new-password" placeholder="Password" aria-label="Password, 8 characters or more" />
          <button type="button" className="sb-go" disabled={busy} onClick={make}>{busy ? 'One moment…' : 'Save'}</button>
        </span>
        {error && <span className="sb-miss" role="alert">{error}</span>}
      </span>}
    </div>
  )
  if (done) return (
    <div className="sb-account">
      <b>{done === 'made' ? 'Your account is ready' : 'You already have an account'}</b>
      <span>Sign in with {email} and your password.</span>
      <a className="sb-chip sb-go--sm" href="/auth/login">Sign in</a>
    </div>
  )
  if (!open) return (
    <div className="sb-account">
      <span>Keep visiting as a guest, or</span>
      <button type="button" className="sb-chip" onClick={() => setOpen(true)}>Create your {COMMUNITY_NAME} Portal account</button>
    </div>
  )
  return (
    <div className="sb-account">
      <b>Your {COMMUNITY_NAME} Portal account</b>
      <span>{email}: choose a password.</span>
      <input className="v4-input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" placeholder="Password, 8 characters or more" aria-label="Password" />
      {error && <span className="sb-error" style={{ padding: 0 }} role="alert">{error}</span>}
      <button type="button" className="sb-chip sb-go--sm" disabled={busy} onClick={make}>{busy ? 'One moment…' : 'Create account'}</button>
    </div>
  )
}
