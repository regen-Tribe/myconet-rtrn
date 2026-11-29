'use client'

import { useState } from 'react'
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
export function AccountBox({ token, email, open: startOpen = false }: { token: string; email: string | null; open?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<'' | 'made' | 'exists'>('')
  async function make() {
    if (password.length < 8) return setError('At least 8 characters.')
    setBusy(true); setError('')
    const res = await fetch(`/api/stays/link/${token}/account`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
    const out = await res.json().catch(() => ({})) as { error?: string; exists?: boolean }
    setBusy(false)
    if (!res.ok) return setError(out.error ?? 'Please try again.')
    setDone(out.exists ? 'exists' : 'made')
  }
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
