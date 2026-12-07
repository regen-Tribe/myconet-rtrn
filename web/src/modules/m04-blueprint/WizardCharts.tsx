'use client'

import React, { useState } from 'react'
import { FW_DATA, PILLAR_STEPS, type PhaseDef } from '@/modules/m04-blueprint/lib/wizard-data'

export function PillarBars({ scores, onJump }: { scores: Record<string, number>; onJump: (id: string) => void }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  return (
    <div>
      {FW_DATA.pillars.map(p => {
        const v = scores[p.id] ?? 0
        const isPerfect = v >= 9.5
        const isHovered = hoveredId === p.id
        const steps = PILLAR_STEPS[p.id] ?? []
        return (
          <div key={p.id} className="pillar-bar">
            <div className="pillar-bar-head">
              <span className="pillar-bar-name">{p.name}</span>
              <span className="pillar-bar-val"
                style={{ cursor: !isPerfect ? 'pointer' : 'default', color: !isPerfect ? p.color : undefined }}
                onMouseEnter={() => !isPerfect && setHoveredId(p.id)}
                onMouseLeave={() => setHoveredId(null)}>
                {v.toFixed(1)}/10
              </span>
            </div>
            <div className="pillar-bar-track"
              onMouseEnter={() => !isPerfect && setHoveredId(p.id)}
              onMouseLeave={() => setHoveredId(null)}>
              <div className="pillar-bar-fill" style={{ width: `${v * 10}%`, background: p.color }}></div>
            </div>
            {isHovered && steps.length > 0 && (
              <div className="pillar-tip"
                onMouseEnter={() => setHoveredId(p.id)}
                onMouseLeave={() => setHoveredId(null)}>
                <div className="pillar-tip-head">Improve {p.name}</div>
                {steps.map(s => (
                  <button key={s.id} className="pillar-tip-step" onClick={() => { onJump(s.id); setHoveredId(null) }}>
                    <span className="pillar-tip-title">{s.title}</span>
                    <span className="pillar-tip-note">{s.note}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function SpiralMini({ currentSpiral, completedSpirals }: { currentSpiral: number; completedSpirals: number[] }) {
  return (
    <div className="spiral-track">
      {[1, 2, 3, 4, 5].map(n => {
        const cls = n === currentSpiral ? 'active' : completedSpirals.includes(n) ? 'passed' : ''
        return <div key={n} className={`spiral-cell ${cls}`}>S{n}</div>
      })}
    </div>
  )
}

export function PillarRadar({ scores, size = 280 }: { scores: Record<string, number>; size?: number }) {
  const pillars = FW_DATA.pillars
  const cx = size / 2, cy = size / 2
  const rMax = size / 2 - 44
  const n = pillars.length
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2
  const point = (i: number, val: number): [number, number] => {
    const r = (val / 10) * rMax
    return [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r]
  }
  const ringPoints = (val: number) => pillars.map((_, i) => point(i, val).join(',')).join(' ')
  const dataPoints = pillars.map((p, i) => point(i, scores[p.id] ?? 0).join(',')).join(' ')

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%">
      {[2.5, 5, 7.5, 10].map(v => (
        <polygon key={v} points={ringPoints(v)} fill="none" stroke="var(--rule)" strokeWidth="1"
          strokeDasharray={v === 10 ? '' : '2 3'} />
      ))}
      {pillars.map((p, i) => {
        const [x, y] = point(i, 10)
        return <line key={p.id} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--rule)" strokeWidth="1" />
      })}
      <polygon points={dataPoints} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
      {pillars.map((p, i) => {
        const [x, y] = point(i, scores[p.id] ?? 0)
        return <circle key={p.id} cx={x} cy={y} r="3" fill={p.color} />
      })}
      {pillars.map((p, i) => {
        const a = angle(i)
        const lx = cx + Math.cos(a) * (rMax + 22)
        const ly = cy + Math.sin(a) * (rMax + 18)
        const cosA = Math.cos(a)
        const anchor = Math.abs(cosA) < 0.2 ? 'middle' : (cosA > 0 ? 'end' : 'start')
        return (
          <text key={p.id} x={lx} y={ly} fontSize="10" fontFamily="var(--mono)"
            fill="var(--ink-3)" textAnchor={anchor} dominantBaseline="middle" fontWeight="500">
            {p.name.toUpperCase()}
          </text>
        )
      })}
    </svg>
  )
}

export function SpiralTimelineLarge({ currentSpiral, completedSpirals, phases }: {
  currentSpiral: number; completedSpirals: number[]; phases: PhaseDef[]
}) {
  const names = ['Proof of Concept', 'Feasibility Validation', 'Capital Formation', 'Construction & Activation', 'Continuous Regeneration']
  return (
    <div style={{ paddingTop: 14 }}>
      {[1, 2, 3, 4, 5].map(n => {
        const phase = phases.find(p => p.spiral === n)
        const isCurrent = n === currentSpiral
        const isPassed = completedSpirals.includes(n)
        return (
          <div key={n} style={{ display: 'grid', gridTemplateColumns: '40px 1fr', gap: 14, marginBottom: 18 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: isCurrent ? 'var(--rnf)' : (isPassed ? 'var(--bg-3)' : 'var(--surface)'),
              border: '1px solid ' + (isCurrent ? 'var(--rnf)' : 'var(--rule)'),
              color: isCurrent ? 'var(--bg)' : 'var(--ink-2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 600,
            }}>S{n}</div>
            <div>
              <div style={{ fontFamily: 'var(--display)', fontSize: 16, lineHeight: 1.2 }}>
                {phase?.spiralName ?? names[n - 1]}
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink-3)', letterSpacing: '0.1em' }}>
                {isCurrent ? 'IN PROGRESS' : isPassed ? 'PASSED' : 'UPCOMING'}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
