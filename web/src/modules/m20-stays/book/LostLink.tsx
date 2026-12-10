'use client'

import { useState } from 'react'

/** "Lost your link?": a new private link by email. The answer is the same whether or not we know the email */
export function LostLink({ gone = false }: { gone?: boolean }) {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState<'' | 'sent' | 'limited'>('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('That email doesn\'t look right.')
    setBusy(true); setError('')
    const res = await fetch('/api/stays/lost-link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) })
    setBusy(false)
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? 'Please try again.')
    setDone((await res.json().catch(() => ({}))).limited ? 'limited' : 'sent')
  }
  return (
    <div className="sp">
      <section className="sp-card">
        <h1>{done ? 'Check your email' : gone ? "This link doesn't open a stay" : 'Get a new link'}</h1>
        {done === 'limited' ? <p>You&apos;ve asked for a link several times today, so we didn&apos;t send another. Look for the ones we sent (in Spam or Promotions too), or reply to any email from us.</p>
          : done ? <p>If we have a request for {email.trim()}, a new private link is on its way. Nothing within a few minutes (look in Spam or Promotions too)? Reply to any email from us.</p> : <>
          <p>{gone ? 'It may be mistyped. ' : ''}Type the email you booked with and we'll send you a new private link.</p>
          <div className="sp-field">
            <input className="v4-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" aria-label="Email" autoComplete="email" style={{ minHeight: 48, fontSize: 16 }} />
            {error && <p className="sb-error" role="alert" style={{ padding: 0 }}>{error}</p>}
            <div><button type="button" className="sb-go" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send me a link'}</button></div>
          </div>
        </>}
      </section>
    </div>
  )
}
