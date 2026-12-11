'use client'

/**
 * A stay's private link: changing the request (BookFlow, mode "edit"), Finish booking (FinishFlow), or, the rest of
 * the time, where the stay is with one main action (StayStatus, every state the guest can land on).
 */
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { rememberGuest } from '../lib/known-guest'
import { BookFlow } from './BookFlow'
import type { BookData } from './book-server'
import type { PrivateView } from './private-server'
import { FinishFlow, type FinishExtras } from './FinishFlow'
import { StayStatus } from './StayStatus'
import { AskDates } from './AskDates'
// Its own look also inside the portal's shell, where StaysShell (which imports it) isn't around it
import '../book.css'

export function PrivateStay({ v, token, book, x, viewer = 'visitor', children }: { v: PrivateView; token: string; book: BookData; x: FinishExtras; viewer?: 'visitor' | 'mine' | 'signed-in'; children?: React.ReactNode }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [finishing, setFinishing] = useState<'' | 'all' | 'balance'>('')
  const [datesOpen, setDatesOpen] = useState(false)
  const [error, setError] = useState('')
  // Closing Finish booking reads the stay again first and closes once it's in: closing straight away showed the screen
  // from before ("Confirmed … pay to keep it" after "I paid") until a reload (QA, 29 Nov)
  const [reading, startReading] = useTransition()
  const [closing, setClosing] = useState(false)
  if (closing && !reading) { setClosing(false); setFinishing('') }
  // "Yes, cancel" stays busy until the cancelled page is in (QA re-test, 29 Nov: about 5 s with nothing changing)
  const [cancelling, setCancelling] = useState<'' | 'sending' | 'reading'>('')
  if (cancelling === 'reading' && !reading) setCancelling('')
  const closeFinish = () => { setClosing(true); startReading(() => router.refresh()) }
  // Remembered on this device, so the portal's Sign up and Sign in fill in who they are (lib/known-guest.ts)
  const myName = [v.me.first_name, v.me.last_name].filter(Boolean).join(' ')
  useEffect(() => {
    if (viewer === 'visitor' && v.me.email) rememberGuest({ name: myName, email: v.me.email, token })
  }, [viewer, myName, v.me.email, token])

  if (editing) return <BookFlow data={book} siteKey="" mode="edit" initial={v.values} token={token} onDone={() => setEditing(false)} />
  // Sent: read the stay again, so the page says what was asked
  if (datesOpen) return <AskDates v={v} book={book} token={token} onDone={sent => { setDatesOpen(false); if (sent) startReading(() => router.refresh()) }} />
  if (finishing) return <FinishFlow v={v} token={token} x={x} balance={finishing === 'balance'} closing={closing} onClose={closeFinish} />

  async function cancel() {
    if (cancelling) return
    setError(''); setCancelling('sending')
    const res = await fetch(`/api/stays/link/${token}/cancel`, { method: 'POST' }).catch(() => null)
    if (!res?.ok) { setCancelling(''); return setError((res ? await res.json().catch(() => ({})) : {}).error ?? 'Could not cancel it. Please try again.') }
    setCancelling('reading'); startReading(() => router.refresh())
  }

  async function withdrawDates() {
    setError('')
    const res = await fetch(`/api/stays/link/${token}/dates`, { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) return setError((res ? await res.json().catch(() => ({})) : {}).error ?? 'Could not withdraw it. Please try again.')
    startReading(() => router.refresh())
  }

  // Every state the guest can land on: the wizard's look, one main action (StayStatus; decisions #120, #122)
  return <>{children}<StayStatus v={v} book={book} x={x} token={token} viewer={viewer} error={error} cancelling={!!cancelling}
    onChange={() => setEditing(true)} onCancel={cancel} onFinish={what => setFinishing(what)}
    onDates={() => setDatesOpen(true)} onWithdrawDates={withdrawDates} /></>
}
