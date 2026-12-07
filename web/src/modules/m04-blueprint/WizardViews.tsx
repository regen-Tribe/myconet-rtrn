'use client'

import { Icon, InlineIcon, type IconName } from '@/core/components/v4'
import React from 'react'
import { FW_DATA, type StepDef, type PhaseDef } from '@/modules/m04-blueprint/lib/wizard-data'
import { computePillarScores, computeGatesPassed, type Values } from '@/modules/m04-blueprint/lib/blueprint-compute'
import { communityName, COMMUNITY_NAME } from '@/core/lib/instance'
import { fact, splitName } from './lib/about-text'
import { Checklist, Crumb, FrameworkTags, ScoreSlider, TextField } from './WizardFields'
import { PillarRadar, SpiralTimelineLarge } from './WizardCharts'

// ── Step / Gate views ─────────────────────────────────────────────────────────

function GateView({ step, phase, values, onPrev, onNext }: {
  step: StepDef; phase: PhaseDef; values: Values; onPrev: () => void; onNext: () => void
}) {
  const criteria = step.criteria ?? []
  const evalCriterion = (metric: string) => {
    const v = values[metric]
    if (typeof v === 'boolean') return v ? 'met' : 'unmet'
    if (typeof v === 'number') return v >= 6 ? 'met' : (v >= 4 ? 'partial' : 'unmet')
    return 'unmet'
  }
  const states = criteria.map(c => evalCriterion(c.metric))
  const metCount = states.filter(s => s === 'met').length
  const ratio = metCount / criteria.length

  let status: string, label: string
  if (ratio >= 0.8) { status = 'ready'; label = 'Ready to proceed' }
  else if (ratio >= 0.5) { status = 'warning'; label = 'Soft gate — proceed with care' }
  else { status = 'not-ready'; label = 'Foundation still forming' }

  return (
    <div>
      <Crumb items={[`Phase ${phase.num} — ${phase.name}`, `Gate ${step.gateNum === 34 ? '3 & 4' : step.gateNum}`]} />
      <div className="gate-hero">
        <div className="gate-num">RNF · Gate Checkpoint</div>
        <h1 className="gate-title">{step.title}</h1>
        <div style={{ fontFamily: 'var(--display)', fontSize: 18, fontStyle: 'italic', color: 'var(--ink-2)', marginTop: 8 }}>
          {step.subtitle}
        </div>
        <div className={`gate-status ${status}`}>● {label}</div>
        <div style={{ marginTop: 18, fontFamily: 'var(--mono)', fontSize: 11, letterSpacing: '0.1em', color: 'var(--ink-3)' }}>
          {metCount} of {criteria.length} criteria met
        </div>
      </div>

      <div className="card-quote">
        Gates prevent the most common failure mode: rushing into the next phase before the foundation is solid. Soft-pass means you may continue, but name what is unfinished.
        <span className="card-quote-attr">— RNF Gate System</span>
      </div>

      <div className="section">
        <div className="section-head">
          <div className="section-title">Criteria</div>
          <div className="section-meta">{metCount}/{criteria.length}</div>
        </div>
        <ul className="criteria-list">
          {criteria.map((c, i) => {
            const s = states[i]
            return (
              <li key={c.id} className="criterion">
                <div className={`criterion-icon ${s === 'met' ? 'met' : 'unmet'}`}>
                  {s === 'met' ? '✓' : (s === 'partial' ? '~' : '·')}
                </div>
                <div className="criterion-text">{c.text}</div>
                <div className="criterion-meta">{s.toUpperCase()}</div>
              </li>
            )
          })}
        </ul>
      </div>

      {status !== 'ready' && (
        <div className="card card-warm">
          <div style={{ fontFamily: 'var(--display)', fontSize: 18, marginBottom: 8 }}><InlineIcon name="alert" />Soft gate</div>
          <div style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.55 }}>
            You can continue, but the unfinished items will compound. Consider returning to earlier steps to strengthen them before moving on.
          </div>
        </div>
      )}

      <div className="nav-row">
        <button className="btn btn-ghost" onClick={onPrev}>← Previous</button>
        <button className={`btn ${status === 'ready' ? 'btn-primary' : 'btn-warm'}`} onClick={onNext}>
          {status === 'ready' ? 'Pass gate & continue →' : 'Continue anyway →'}
        </button>
      </div>
    </div>
  )
}

export function StepView({ step, phase, values, onField, onSlider, onCheck, onNext, onPrev, onImport, extra }: {
  step: StepDef; phase: PhaseDef; values: Values;
  /** Step-specific content shown after the fields (e.g. Step 1.4's community values) */
  extra?: React.ReactNode;
  onField: (id: string, val: unknown) => void;
  onSlider: (id: string, val: number) => void;
  onCheck: (id: string, val: unknown) => void;
  onNext: () => void; onPrev: () => void;
  onImport: (step: StepDef, section: string) => void;
}) {
  if (step.kind === 'gate') {
    return <GateView step={step} phase={phase} values={values} onPrev={onPrev} onNext={onNext} />
  }

  // A render helper, not a component — a component defined here would remount every render
  const importButton = (section: string) => (
    <button className="btn-section-import" onClick={() => onImport(step, section)}
      title="Use AI to fill this section from a document">
      <span className="btn-section-import-icon"><Icon name="spark" size={16} /></span>
      Import doc
    </button>
  )

  return (
    <div>
      <Crumb items={[`Phase ${phase.num} — ${phase.name}`, `Step ${step.num}`]} />
      <h1 className="step-title">{step.title}</h1>
      {step.lede && <p className="step-lede">{step.lede}</p>}
      <FrameworkTags items={step.tagLines} />

      {step.fields && step.fields.length > 0 && (
        <div className="section">
          <div className="section-head">
            <div className="section-title">Reflect &amp; record</div>
            <div className="section-meta-row">
              {importButton('fields')}
              <span className="section-meta">Saved automatically</span>
            </div>
          </div>
          {step.fields.map(f => (
            <TextField key={f.id} field={f} value={values[f.id]}
              onChange={onField} statusValue={values[f.id + '_status']} />
          ))}
        </div>
      )}

      {extra}

      {step.checklist && step.checklist.length > 0 && (
        <div className="section">
          <div className="section-head">
            <div className="section-title">Checklist</div>
            <div className="section-meta-row">
              {importButton('checklist')}
              <span className="section-meta">{step.checklist.filter(c => values[c.id]).length} / {step.checklist.length}</span>
            </div>
          </div>
          <Checklist items={step.checklist} values={values} onChange={onCheck} onField={onField} />
        </div>
      )}

      {step.sliders && step.sliders.length > 0 && (
        <div className="section">
          <div className="section-head">
            <div className="section-title">Self-assessment</div>
            <div className="section-meta-row">
              {importButton('sliders')}
              <span className="section-meta">Drag to score 0–10</span>
            </div>
          </div>
          {step.sliders.map(s => (
            <ScoreSlider key={s.id} id={s.id} label={s.label} frame={s.frame}
              guide={s.guide} value={values[s.id]}
              onChange={onSlider} />
          ))}
        </div>
      )}

      <div className="nav-row">
        <button className="btn btn-ghost" onClick={onPrev}>← Previous</button>
        <button className="btn btn-primary" onClick={onNext}>Save &amp; continue →</button>
      </div>
    </div>
  )
}

export function WelcomeView({ onStart, hasProgress, onJumpToDashboard, onImport, readOnly }: {
  onStart: () => void; hasProgress: boolean; onJumpToDashboard: () => void; onImport: () => void; readOnly: boolean
}) {
  const fws = FW_DATA.frameworks
  return (
    <div>
      <Crumb items={['Wizard', 'Welcome']} />
      <div className="welcome-hero">
        <div className="eyebrow">Regenerative Neighborhood Framework · v2.0</div>
        <h1 className="welcome-title">From spark to living community.</h1>
        <p className="welcome-lede">
          A guided wizard that walks you through four phases — Spark, Prove, Build, Live — using four interlocking frameworks. Reflect, score, gate-check, and walk away with a project document you can share.
        </p>
      </div>

      <div className="section">
        <div className="section-head">
          <div className="section-title">The four frameworks</div>
          <div className="section-meta">All four are always at play</div>
        </div>
        <div className="framework-grid">
          {Object.entries(fws).map(([k, fw]) => (
            <div key={k} className="fw-card">
              <div className="fw-card-bar" style={{ background: fw.color }}></div>
              <div style={{ paddingLeft: 14 }}>
                <div className="fw-card-name">{fw.full}</div>
                <div className="fw-card-tag">{fw.name} · {fw.tag}</div>
                <div className="fw-card-text">{fw.blurb}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card-quote">
        Coherence between Intention, Structure, and Practice — and the balance between Individual and Community — are under constant challenge. Conflicts can generally be traced to neglecting one of the layers.
        <span className="card-quote-attr">— RCOS / CLIPS principle</span>
      </div>

      <div className="section">
        <div className="section-head">
          <div className="section-title">Two ways to move faster</div>
          <div className="section-meta">Helpers built into the wizard</div>
        </div>
        <div className="welcome-helpers">
          <div className="helper-card">
            <div className="helper-icon-wrap">
              <span className="guide-icon" style={{ width: 22, height: 22, fontSize: 13, background: 'var(--accent)', color: '#fff' }}>?</span>
            </div>
            <div className="helper-body">
              <div className="helper-title">Guide buttons explain every question</div>
              <div className="helper-text">
                Whenever you see a small <span className="inline-pill">? Guide</span> button next to a question, click it. A short, plain-language explainer pops up — what the question is really asking, why it matters, and examples to think with.
              </div>
            </div>
          </div>
          {!readOnly && (
            <div className="helper-card helper-card-action">
              <div className="helper-icon-wrap">
                <Icon name="spark" size={24} />
              </div>
              <div className="helper-body">
                <div className="helper-title">Already have documents? Let AI fill it in.</div>
                <div className="helper-text">
                  Upload a charter, vision deck, business plan, or meeting notes. The wizard reads your document and proposes answers across every section — text fields, scores, and checklist notes. You review and confirm each one before it&rsquo;s saved.
                </div>
                <button className="btn btn-primary helper-btn" onClick={onImport}>
                  <InlineIcon name="spark" />Upload a document to start
                </button>
                <div style={{ fontSize: 10, color: 'var(--ink-3)', marginTop: 6, fontFamily: 'var(--mono)', letterSpacing: '0.08em' }}>v3.07</div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <div className="section-title">What you&rsquo;ll do</div>
          <div className="section-meta">~ 4 sessions · save &amp; resume</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {[
            ['1. Reflect', 'Write your why, your team, your vision, your agreements. Worksheets at every step.'],
            ['2. Self-score', 'Rate your readiness across pillars and layers. Watch your radar fill in real time.'],
            ['3. Gate-check', 'At each gate, see if you\'re ready to proceed. Soft gates warn but don\'t block.'],
            ['4. Export', 'Print or download a full project document for your founding team.'],
          ].map(([title, text]) => (
            <div key={title} className="card">
              <div style={{ fontFamily: 'var(--display)', fontSize: 20, marginBottom: 6 }}>{title}</div>
              <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>{text}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="nav-row">
        <div className="row gap-8">
          {hasProgress && <button className="btn btn-ghost" onClick={onJumpToDashboard}>View dashboard</button>}
          <button className="btn" onClick={onImport}><InlineIcon name="spark" />Import from document</button>
        </div>
        <button className="btn btn-primary" onClick={onStart}>
          {hasProgress ? 'Resume →' : 'Begin Phase 1 →'}
        </button>
      </div>
    </div>
  )
}

export function DashboardView({ values, onJump, onPrint, setupTodo }: {
  values: Values; onJump: (id: string) => void; onPrint: () => void
  /** Setup steps still open: shown as a checklist until they're done */
  setupTodo: { id: string; label: string; required?: boolean }[]
}) {
  const pillarScores = computePillarScores(values)
  const overall = Object.values(pillarScores).reduce((a, b) => a + b, 0) / 5

  const phaseProgress = FW_DATA.phases.map(p => {
    const totalSteps = p.steps.filter(s => s.kind !== 'gate').length
    let answered = 0
    p.steps.forEach(s => {
      if (s.kind === 'gate') return
      const hasAny = (s.fields ?? []).some(f => values[f.id] && String(values[f.id]).length > 5)
      const hasSliders = (s.sliders ?? []).some(sl => values[sl.id] != null)
      const hasChecks = (s.checklist ?? []).some(c => values[c.id])
      if (hasAny || hasSliders || hasChecks) answered++
    })
    return { phase: p, ratio: answered / totalSteps, answered, total: totalSteps }
  })

  const currentPhaseIndex = phaseProgress.findIndex(p => p.ratio < 1)
  const currentSpiral = currentPhaseIndex < 0 ? 5 : FW_DATA.phases[currentPhaseIndex].spiral
  const completedSpirals = FW_DATA.phases.slice(0, currentPhaseIndex < 0 ? 4 : currentPhaseIndex).map(p => p.spiral)

  return (
    <div>
      <Crumb items={['Project', 'Dashboard']} />
      <h1 className="step-title">{splitName(communityName(values), COMMUNITY_NAME).name} — Plan</h1>
      <p className="step-lede">A live diagnostic across pillars, phases, and frameworks.</p>

      {setupTodo.length > 0 && (
        <div className="card" style={{ background: 'var(--warn-soft)', padding: '12px 16px', borderRadius: 'var(--radius)', fontSize: 13, marginBottom: 20 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Setup isn&rsquo;t finished yet</div>
          {setupTodo.map(t => (
            <div key={t.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '4px 0' }}>
              <span>☐ {t.label}{t.required ? '' : <span style={{ color: 'var(--ink-3)' }}> (optional)</span>}</span>
              <button className="btn" style={{ fontSize: 12 }} onClick={() => onJump(t.id)}>Go →</button>
            </div>
          ))}
        </div>
      )}

      {/* Land & Scale stat boxes */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 28 }}>
        {[
          { icon: 'home' as IconName, label: 'Homes planned', full: String(values.planned_homes ?? '') || null },
          { icon: 'globe' as IconName, label: 'Land size',     full: String(values.land_size ?? '') || null },
          { icon: 'pin' as IconName, label: 'Country',       full: String(values.project_country ?? '') || null },
        ].map(s => ({ ...s, value: fact(s.full) })).map(s => (
          // The short fact, as on About; the whole answer on hover (Sonia, 20 Nov: full answers here were unreadable)
          <div key={s.label} title={s.full ?? undefined} style={{
            background: 'var(--surface)', border: '1px solid var(--rule)',
            borderRadius: 12, padding: '20px 22px',
            display: 'flex', flexDirection: 'column' as const, gap: 8,
          }}>
            <Icon name={s.icon} size={28} />
            <div style={{ fontFamily: 'var(--mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: 'var(--ink-4)' }}>
              {s.label}
            </div>
            <div style={{ fontFamily: 'var(--display)', fontSize: 24, fontWeight: 500, letterSpacing: '-0.02em', color: 'var(--ink)', lineHeight: 1.15 }}>
              {s.value ?? <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--ink-4)', fontFamily: 'inherit' }}>Not set — edit blueprint</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="metric-grid">
        <div className="metric">
          <div className="metric-label">Overall readiness</div>
          <div className="metric-value">{overall.toFixed(1)}<span style={{ fontSize: 14, color: 'var(--ink-3)' }}> / 10</span></div>
          <div className="metric-note">across 5 pillars</div>
        </div>
        <div className="metric">
          <div className="metric-label">Current spiral</div>
          <div className="metric-value">S{currentSpiral}</div>
          <div className="metric-note">{FW_DATA.phases[Math.max(0, currentPhaseIndex)]?.spiralName ?? 'Continuous regeneration'}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Phases active</div>
          <div className="metric-value">{Math.max(1, currentPhaseIndex < 0 ? 4 : currentPhaseIndex + 1)}<span style={{ fontSize: 14, color: 'var(--ink-3)' }}> / 4</span></div>
          <div className="metric-note">spark → live</div>
        </div>
        <div className="metric">
          <div className="metric-label">Gates passed</div>
          <div className="metric-value">{computeGatesPassed(values)}<span style={{ fontSize: 14, color: 'var(--ink-3)' }}> / 4</span></div>
          <div className="metric-note">RNF checkpoints</div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="card">
          <div className="rail-title">RNF Pillars</div>
          <PillarRadar scores={pillarScores} />
        </div>
        <div className="card">
          <div className="rail-title">5-Spiral Timeline</div>
          <SpiralTimelineLarge currentSpiral={currentSpiral} completedSpirals={completedSpirals} phases={FW_DATA.phases} />
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <div className="section-title">Phase progress</div>
          <div className="section-meta">Click to jump in</div>
        </div>
        {phaseProgress.map(({ phase, ratio, answered, total }) => (
          <div key={phase.id} className="card" style={{ cursor: 'pointer' }} onClick={() => onJump(phase.steps[0].id)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <div>
                <span style={{ color: 'var(--ink-3)', marginRight: 10, fontSize: 11, fontFamily: 'var(--mono)' }}>{phase.num}</span>
                <span style={{ fontFamily: 'var(--display)', fontSize: 22 }}>{phase.name}</span>
                <span style={{ color: 'var(--ink-3)', marginLeft: 10, fontSize: 13 }}>· {phase.subtitle}</span>
              </div>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)' }}>{answered}/{total} steps</span>
            </div>
            <div style={{ height: 4, background: 'var(--rule-soft)', borderRadius: 2 }}>
              <div style={{ height: '100%', width: `${ratio * 100}%`, background: 'var(--rnf)', borderRadius: 2, transition: 'width 300ms' }}></div>
            </div>
          </div>
        ))}
      </div>

      <div className="nav-row">
        <button className="btn btn-ghost" onClick={() => onJump('welcome')}>← Welcome</button>
        <div className="row gap-8">
          <button className="btn" onClick={onPrint}><InlineIcon name="file" />Export project document</button>
          <button className="btn btn-primary" onClick={() => {
            const next = phaseProgress.find(p => p.ratio < 1)
            const firstNonGate = next?.phase.steps.find(s => s.kind !== 'gate')?.id
            onJump(firstNonGate ?? FW_DATA.phases[0].steps[0].id)
          }}>Continue where I left off →</button>
        </div>
      </div>
    </div>
  )
}
