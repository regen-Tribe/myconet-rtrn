'use client'
import { useState } from 'react'
import { DESIGN_REVIEW } from '@/core/lib/instance'
import { Icon } from '@/core/components/v4'
import { createClient } from '@/core/lib/supabase/client'

/** A task's priority (v4.32.0): deliverables.priority */
export type Priority = 'none' | 'low' | 'medium' | 'high'

export const PRIORITIES: { value: Priority; label: string; color: string }[] = [
  { value: 'none', label: 'None', color: 'var(--ink-4)' },
  { value: 'low', label: 'Low', color: '#0ea5e9' },
  { value: 'medium', label: 'Med', color: '#f59e0b' },
  { value: 'high', label: 'High', color: '#ef4444' },
]

const meta = (p: string | null | undefined) => PRIORITIES.find(x => x.value === p) ?? PRIORITIES[0]

/** The badge on a task card or row; nothing for "none" */
export function PriorityBadge({ priority }: { priority?: string | null }) {
  const m = meta(priority)
  if (m.value === 'none') return null
  // Design review: priority is a result-style badge, not a sixth colour. High needs attention; Low and Med are quiet.
  if (DESIGN_REVIEW) return (
    <span title={`Priority: ${m.label}`} className={`v4-result ${m.value === 'high' ? 'v4-result--attention prio-high' : 'v4-result--neutral'} ops5-prio`}>
      {m.value === 'high' && <Icon name="up" size={12} />}{m.value === 'medium' ? 'Medium' : m.label}
    </span>
  )
  return (
    <span title={`Priority: ${m.label}`} className={m.value === 'high' ? 'prio-high' : undefined} style={{ fontSize: 9, fontWeight: 700, color: m.color, background: `color-mix(in srgb, ${m.color} 12%, transparent)`, padding: '1px 6px', borderRadius: 20, whiteSpace: 'nowrap' }}>
      {m.value === 'high' ? '▲ ' : ''}{m.label}
    </span>
  )
}

/**
 * The priority on a task card, changed right there (Oscar: "we should be able to edit the prioity dircetly on the task card
 * as a drop down"): for those who may edit the task, a small select dressed as the badge; for everyone else, the badge.
 * It saves at once (the database checks who may, and confirms a draft: edit_confirms_draft) and never opens the card or
 * starts a drag. "None" shows as a quiet "Priority" so there's something to click.
 */
export function PriorityPicker({ taskId, priority, canEdit, onSaved }: {
  taskId: string
  priority?: string | null
  canEdit: boolean
  onSaved?: (p: Priority) => void
}) {
  const [value, setValue] = useState<Priority>((meta(priority).value))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!canEdit) return <PriorityBadge priority={value} />
  const m = meta(value)
  async function pick(next: Priority) {
    const was = value
    setValue(next); setBusy(true); setError('')
    const { data, error: e } = await createClient().from('deliverables').update({ priority: next }).eq('id', taskId).select('id')
    setBusy(false)
    if (e || !data?.length) { setValue(was); setError(e?.message ?? 'Not saved'); return }
    onSaved?.(next)
  }
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  return (
    <span className={`prio-pick${m.value === 'high' ? ' prio-high' : ''}`} onClick={stop} onMouseDown={stop} onPointerDown={stop} onKeyDown={stop}
      draggable={false} onDragStart={e => { e.preventDefault(); e.stopPropagation() }} title={error || `Priority: ${m.label} (change it here)`}>
      <select value={value} disabled={busy} onChange={e => pick(e.target.value as Priority)} aria-label="Priority"
        className={`prio-pick__select prio-pick__select--${m.value}`}>
        {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.value === 'none' ? 'No priority' : p.value === 'medium' ? 'Medium' : p.label}</option>)}
      </select>
      {error && <span className="prio-pick__err" aria-live="polite">!</span>}
    </span>
  )
}

/** The four-step slider in the task pop-up: None · Low · Med · High */
export function PrioritySlider({ value, onChange, id }: { value: Priority; onChange: (p: Priority) => void; id?: string }) {
  const i = PRIORITIES.findIndex(p => p.value === value)
  const m = PRIORITIES[Math.max(0, i)]
  return (
    <div>
      <input
        id={id}
        type="range" min={0} max={3} step={1} value={Math.max(0, i)}
        onChange={e => onChange(PRIORITIES[Number(e.target.value)].value)}
        aria-valuetext={m.label}
        style={{ width: '100%', accentColor: m.value === 'none' ? 'var(--ink-3)' : m.color, cursor: 'pointer' }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
        {PRIORITIES.map(p => (
          <button
            key={p.value} type="button" onClick={() => onChange(p.value)}
            style={{ background: 'none', border: 'none', padding: '2px 0', cursor: 'pointer', fontFamily: 'inherit', fontSize: 11, color: p.value === value ? p.color : 'var(--ink-4)', fontWeight: p.value === value ? 700 : 500 }}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  )
}
