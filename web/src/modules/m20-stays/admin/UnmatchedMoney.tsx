'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button, List, ListRow, Result } from '@/core/components/v4'
import { createClient } from '@/core/lib/supabase/client'
import { day, money } from '../lib/show'

export interface Unmatched { id: string; received_at: string | null; created_at: string; amount: number | null; currency: string | null; sender: string | null; reference: string | null }

/**
 * Money Wise says came in that names no stay (step 7): admins match it to a stay by its reference, or set it aside
 * (not for a stay). The hospitality lead sees the list.
 */
export function UnmatchedMoney({ rows, admin }: { rows: Unmatched[]; admin: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState('')
  const [ref, setRef] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function act(id: string, how: 'match' | 'aside') {
    setBusy(true); setError('')
    if (how === 'match') {
      const res = await fetch(`/api/stays/admin/incoming/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref }) })
      if (!res.ok) { setBusy(false); return setError((await res.json().catch(() => ({}))).error ?? 'Could not match it.') }
    } else {
      const { error: e } = await createClient().from('stay_incoming_payments').update({ set_aside_at: new Date().toISOString() }).eq('id', id)
      if (e) { setBusy(false); return setError(e.message) }
    }
    setBusy(false); setOpen(''); setRef(''); router.refresh()
  }
  return (
    <List>
      {rows.map(r => (
        <div key={r.id}>
          <ListRow title={`${money(r.amount, r.currency ?? 'USD')}${r.sender ? ` from ${r.sender}` : ''}`}
            meta={<>{[day((r.received_at ?? r.created_at).slice(0, 10)), r.reference ? `“${r.reference}”` : 'no reference'].join(' · ')}<span className="sty-flag"><Result tone="attention">No stay found</Result></span></>}
            onClick={admin ? () => { setOpen(open === r.id ? '' : r.id); setError('') } : undefined} />
          {admin && open === r.id && (
            <div className="sty-row sty-match">
              <input className="v4-input sty-input" value={ref} onChange={e => setRef(e.target.value)} placeholder="The stay's reference, as on the stay's page" aria-label="The stay's reference" />
              <Button size="sm" disabled={busy || !ref.trim()} onClick={() => act(r.id, 'match')}>Match</Button>
              <Button size="sm" variant="quiet" disabled={busy} onClick={() => act(r.id, 'aside')}>Not for a stay</Button>
              {error && <p className="sty-error" role="alert">{error}</p>}
            </div>
          )}
        </div>
      ))}
    </List>
  )
}
