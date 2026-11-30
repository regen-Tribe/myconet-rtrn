'use client'
import { useState } from 'react'
import { CirclePicker } from '@/core/components/v4/CirclePicker'
import { useCircles } from '@/core/components/CirclesProvider'

/** The circle picker, full size and compact, with this community's circles, for /design. Saves nothing. */
export function CirclePickerDemo() {
  const circles = useCircles()
  const [one, setOne] = useState('')
  const [row, setRow] = useState<string>(circles.slugs[0] ?? '')
  const [lead, setLead] = useState<string>(circles.slugs[1] ?? circles.slugs[0] ?? '')
  if (!circles.slugs.length) return <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-3)' }}>This community has no circles yet.</p>
  const label: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 6 }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, alignItems: 'start' }}>
      <div>
        <label style={label} htmlFor="demo-circle">In a form</label>
        <CirclePicker id="demo-circle" value={one} onChange={setOne} />
      </div>
      <div>
        <span style={label}>In a table row or a toolbar</span>
        <CirclePicker size="sm" value={row} onChange={setRow} emptyLabel="All circles" label="Filter by circle" />
      </div>
      <div>
        <label style={label} htmlFor="demo-lead">Only the circles you lead</label>
        <CirclePicker id="demo-lead" value={lead} onChange={setLead} allowEmpty={false}
          isAllowed={s => s === circles.slugs[0] || s === circles.slugs[1]} notAllowedTitle="You can only choose circles you lead." />
      </div>
    </div>
  )
}
