'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/core/components/v4'
import type { RoomRow } from './admin-server'
import { PhoneField } from '../book/PhoneField'

interface P { firstName: string; lastName: string; email: string; isChild: boolean; age: string }
const blank = (isChild = false): P => ({ firstName: '', lastName: '', email: '', isChild, age: '' })

/**
 * Add a stay by hand: a request from the old website form or WhatsApp, with the same fields the booking asks, so
 * nothing stays behind in Wix or an email. Admins and the hospitality lead; everyone on it gets a placeholder profile.
 */
export function AddStay({ rooms }: { rooms: RoomRow[] }) {
  const router = useRouter()
  const [people, setPeople] = useState<P[]>([blank()])
  const [f, setF] = useState({
    checkIn: '', checkOut: '', itemId: '', nothingFree: false, noWhatsapp: false, wish: '', phone: '', hoursPerWeek: '', skills: '',
    about: '', what_brings_you: '', daily_work: '', exchange_experience: '', heard_from: '', source: 'website-form', sourceNote: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF(v => ({ ...v, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }))
  const [lead, setLead] = useState(false)
  const setP = (i: number, k: keyof P, v: string | boolean) => setPeople(ps => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p)))

  async function save() {
    setBusy(true); setError('')
    const res = await fetch('/api/stays/admin/add', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lead,
        checkIn: f.checkIn, checkOut: f.checkOut, itemId: f.nothingFree ? null : f.itemId, nothingFree: f.nothingFree, wish: f.wish,
        people: people.map(p => ({ ...p, age: p.isChild ? Number(p.age) : null, email: p.isChild ? '' : p.email })),
        phone: f.phone, hoursPerWeek: Number(f.hoursPerWeek) || null, contribute: Number(f.hoursPerWeek) > 0,
        skills: f.skills.split(',').map(s => s.trim()).filter(Boolean),
        answers: { no_whatsapp: f.noWhatsapp, about: f.about, what_brings_you: f.what_brings_you, daily_work: f.daily_work, exchange_experience: f.exchange_experience, heard_from: f.heard_from },
        source: f.source, sourceNote: f.sourceNote,
      }),
    })
    const out = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(out.error ?? 'Could not save it.')
    router.push(`/admin/stays/${out.id}`)
  }

  return (
    <div className="v4-page sty sty-add">
      <h1 className="v4-ph__title">{lead ? 'Add a lead' : 'Add a stay'}</h1>
      <p className="sty-sub">For a request from the old website form or WhatsApp, or someone you're talking to in a DM. Nothing is emailed.</p>
      <label className="sty-check"><input type="checkbox" checked={lead} onChange={e => setLead(e.target.checked)} /> Just a lead: no request yet (a DM, a chat). Dates and room can wait; a WhatsApp number is enough.</label>

      <section className="v4-card sty-block">
        <h2 className="sty-h2">Dates and room</h2>
        <div className="sty-form">
          <label>Arrives<input className="v4-input" type="date" value={f.checkIn} onChange={set('checkIn')} /></label>
          <label>Leaves<input className="v4-input" type="date" value={f.checkOut} onChange={set('checkOut')} /></label>
          <label className="sty-wide">Room<select className="v4-select" value={f.itemId} onChange={set('itemId')} disabled={f.nothingFree}><option value="">Pick a room</option>{rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="sty-check sty-wide"><input type="checkbox" checked={f.nothingFree} onChange={set('nothingFree')} /> Nothing they want is available (Waitlist)</label>
          {f.nothingFree && <label className="sty-wide">What they'd like<input className="v4-input" value={f.wish} onChange={set('wish')} placeholder="Kind of room, budget, flexible dates" /></label>}
        </div>
      </section>

      <section className="v4-card sty-block">
        <h2 className="sty-h2">Who's coming</h2>
        {people.map((p, i) => (
          <div key={i} className="sty-form sty-person">
            <label>{p.isChild ? 'Child' : i === 0 ? 'First name' : 'First name'}<input className="v4-input" value={p.firstName} onChange={e => setP(i, 'firstName', e.target.value)} /></label>
            {p.isChild ? <label>Age<input className="v4-input" inputMode="numeric" value={p.age} onChange={e => setP(i, 'age', e.target.value)} /></label>
              : <label>Last name<input className="v4-input" value={p.lastName} onChange={e => setP(i, 'lastName', e.target.value)} /></label>}
            {!p.isChild && <label className="sty-wide">Email<input className="v4-input" type="email" value={p.email} onChange={e => setP(i, 'email', e.target.value)} /></label>}
            {i > 0 && <Button size="sm" variant="quiet" onClick={() => setPeople(ps => ps.filter((_, j) => j !== i))}>Remove</Button>}
          </div>
        ))}
        <div className="sty-row">
          <Button size="sm" variant="secondary" icon="plus" onClick={() => setPeople(ps => [...ps, blank()])}>Add a person</Button>
          <Button size="sm" variant="secondary" icon="plus" onClick={() => setPeople(ps => [...ps, blank(true)])}>Add a child</Button>
        </div>
        <div className="sty-form">
          {/* The booking's own field (country code with flags, then the number), saved as the same +number */}
          <div className="sty-wide sty-phone">
            <span>{f.noWhatsapp ? 'Phone number' : 'WhatsApp'}</span>
            <PhoneField value={f.phone} onChange={p => setF(v => ({ ...v, phone: p }))} label={f.noWhatsapp ? 'Phone number' : 'WhatsApp number'} />
            <label className="sb-nowa"><input type="checkbox" checked={f.noWhatsapp} onChange={set('noWhatsapp')} /> No WhatsApp: this is their phone number</label>
          </div>
        </div>
      </section>

      <section className="v4-card sty-block">
        <h2 className="sty-h2">Time and answers</h2>
        <div className="sty-form">
          <label>Hours a week<input className="v4-input" inputMode="numeric" value={f.hoursPerWeek} onChange={set('hoursPerWeek')} placeholder="0" /></label>
          <label>Own job or projects<select className="v4-select" value={f.daily_work} onChange={set('daily_work')}><option value="">Not asked</option><option value="no">No</option><option value="part_time">Yes, part-time</option><option value="full_time">Yes, full-time</option></select></label>
          <label className="sty-wide">Skills, with commas<input className="v4-input" value={f.skills} onChange={set('skills')} placeholder="Kitchen, garden" /></label>
          <label className="sty-wide">About them<textarea className="v4-input" rows={2} value={f.about} onChange={set('about')} /></label>
          <label className="sty-wide">What brings them here<textarea className="v4-input" rows={2} value={f.what_brings_you} onChange={set('what_brings_you')} /></label>
          <label className="sty-wide">Work exchange before<input className="v4-input" value={f.exchange_experience} onChange={set('exchange_experience')} /></label>
          <label>Came from<select className="v4-select" value={f.source} onChange={set('source')}>
            <option value="website-form">The old website form</option><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option>
            <option value="workaway">Workaway</option><option value="member">A member</option><option value="other">Something else</option>
          </select></label>
          <label>How they heard<input className="v4-input" value={f.heard_from} onChange={set('heard_from')} /></label>
        </div>
      </section>

      {error && <p className="sty-error" role="alert">{error}</p>}
      <div className="sty-row"><Button disabled={busy} onClick={save}>{busy ? 'Saving…' : lead ? 'Save the lead' : 'Save the stay'}</Button><Button variant="quiet" href="/admin/people">Cancel</Button></div>
    </div>
  )
}
