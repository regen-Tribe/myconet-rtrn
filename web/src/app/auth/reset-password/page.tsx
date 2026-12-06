'use client'
import { Suspense, useEffect, useState } from 'react'
import { createClient } from '@/core/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from '@/core/components/v4/lucide-compat'
import { AuthField, AuthFrame, AuthHead, AuthNotice } from '../AuthReview'
import { CLAIM_KEY } from '@/modules/m05-join/join-now-screens'

function ResetPasswordForm() {
  const supabase = createClient()
  const router = useRouter()
  const searchParams = useSearchParams()

  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    // Links arrive as ?code= (asked for on this site) or #access_token= (sent by an
    // admin or from Supabase); a failed link carries error_description instead
    const hash = new URLSearchParams(window.location.hash.slice(1))
    const code = searchParams.get('code')
    const failed = hash.get('error_description') ?? searchParams.get('error_description')
    const expired = 'This reset link has expired or was already used. Links work once, for an hour, in the same browser you asked from. Request a new one below.'

    if (failed) { setError(expired); return }
    if (hash.get('access_token') && hash.get('refresh_token')) {
      supabase.auth.setSession({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')! })
        .then(({ error }) => {
          window.history.replaceState(null, '', window.location.pathname)
          if (error) setError(expired)
          else setReady(true)
        })
      return
    }
    if (!code) { setError('This page needs the link from your reset email. Request a new one below.'); return }
    supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) setError(expired)
      else setReady(true)
    })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) { setError("Passwords don't match"); return }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return }
    setError('')
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setError(error.message)
    } else {
      setDone(true)
      // Signing up with an address that was already known (a guest who booked) sends this link: it makes the
      // profile theirs, and the onboarding carries on (JoinNow, CLAIM_KEY)
      let claim = false
      try { claim = window.localStorage.getItem(CLAIM_KEY) === '1'; window.localStorage.removeItem(CLAIM_KEY) } catch { /* private mode */ }
      setTimeout(() => router.push(claim ? '/join' : '/members'), 2000)
    }
    setLoading(false)
  }

  // Design review (#65–#67): the same states in the white card; only the look and a few words differ
  if (done) return (
    <AuthNotice icon="check-circle" title="Password updated">
      <p>Taking you on…</p>
    </AuthNotice>
  )
  return (
    <>
      <AuthHead title="Set a new password" />
      {error && !ready ? (
        <>
          <p className="arv__error" role="alert">{error}</p>
          <button type="button" className="arv__btn arv__btn--secondary" onClick={() => router.push('/auth/login?mode=forgot')}>Request a new link</button>
        </>
      ) : !ready ? (
        <div className="arv__spin"><Loader2 className="animate-spin" size={24} /></div>
      ) : (
        <form onSubmit={handleSubmit} className="arv__form">
          <AuthField id="new-password" label="New password">
            <input id="new-password" className="arv__input" type="password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" />
          </AuthField>
          <AuthField id="confirm-password" label="Confirm password">
            <input id="confirm-password" className="arv__input" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="The same again" />
          </AuthField>
          {error && <p className="arv__error" role="alert">{error}</p>}
          <button type="submit" className="arv__btn" disabled={loading}>{loading ? 'Updating…' : 'Update password'}</button>
        </form>
      )}
    </>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthFrame about={false}>
      <Suspense fallback={<div className="arv__spin"><Loader2 className="animate-spin" size={24} /></div>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthFrame>
  )
}
