'use client'

import { useState } from 'react'
import { Label } from '@/core/components/ui/label'
import { Slider } from '@/core/components/ui/slider'
import { Icon as V4Icon } from '@/core/components/v4'

export function OceanSlider({ label, value, onChange, low, high }: {
  label: string; value: number; onChange: (v: number) => void; description?: string
  low: string; high: string
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <Label className="font-medium">{label}</Label>
        <span className="text-sm text-muted-foreground">{value}%</span>
      </div>
      <Slider value={[value]} onValueChange={([v]: number[]) => onChange(v)} max={100} step={5} />
      <div className="flex justify-between">
        <span className="text-xs text-muted-foreground">{low}</span>
        <span className="text-xs text-muted-foreground">{high}</span>
      </div>
    </div>
  )
}

/** Values as names, one chip each (#89); stored one per line in values_principles */
export function ValueChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = () => { const t = draft.trim(); if (t && !value.some(v => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]); setDraft('') }
  return (
    <div className="pp" style={{ gap: 10 }}>
      {value.length > 0 && (
        <div className="pp-pills">
          {value.map(v => <button key={v} type="button" className="pp-pill" aria-pressed="true" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter(x => x !== v))}>{v}<V4Icon name="x" size={16} /></button>)}
        </div>
      )}
      <div className="pp-own">
        <input className="v4-input" value={draft} onChange={e => setDraft(e.target.value)} maxLength={40} placeholder="e.g. Honesty" aria-label="Add a value"
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} />
        <button type="button" className="v4-btn v4-btn--secondary v4-btn--sm" onClick={add} disabled={!draft.trim()}>Add</button>
      </div>
    </div>
  )
}

/** One field, laid out the same way everywhere (decision #134): its label, a hint under the label when it needs one,
 *  then the box to fill in. `id` is where "Still to add" scrolls to. */
export function Field({ label, hint, id, children }: { label: React.ReactNode; hint?: React.ReactNode; id?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 pe4-field" id={id}>
      <Label className="pe4-field__label">{label}</Label>
      {hint && <p className="text-xs text-muted-foreground pe4-field__hint">{hint}</p>}
      {children}
    </div>
  )
}

/** A repeatable item (an offer, a request, a travel plan): its name and a remove button, then its fields */
export function ItemCard({ title, onRemove, removeLabel, children }: { title: string; onRemove: () => void; removeLabel: string; children: React.ReactNode }) {
  return (
    <div className="pe4-item">
      <div className="pe4-item__head">
        <p className="pe4-item__title">{title}</p>
        <button type="button" className="pe4-item__x" onClick={onRemove} aria-label={removeLabel}><V4Icon name="x" size={16} /></button>
      </div>
      {children}
    </div>
  )
}
