'use client'

import React, { useState, useEffect, useRef } from 'react'
import { type StepDef, type GuideContent } from '@/modules/m04-blueprint/lib/wizard-data'
import { type Values } from '@/modules/m04-blueprint/lib/blueprint-compute'

// ── Sub-components ────────────────────────────────────────────────────────────

function GuideButton({ guide }: { guide?: GuideContent }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  if (!guide) return null
  return (
    <span className="guide-wrap" ref={ref}>
      <button type="button" className={`guide-btn${open ? ' open' : ''}`}
        onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="How to answer this">
        <span className="guide-icon">?</span>
        <span className="guide-label">Guide</span>
      </button>
      {open && (
        <div className="guide-pop" role="dialog">
          <div className="guide-pop-head">
            <div className="guide-pop-title">{guide.title}</div>
            {guide.source && <div className="guide-pop-source">{guide.source}</div>}
          </div>
          <div className="guide-pop-body">
            {(guide.body ?? []).map((p, i) => <p key={i}>{p}</p>)}
          </div>
          <button className="guide-pop-close" onClick={() => setOpen(false)}>Close</button>
        </div>
      )}
    </span>
  )
}

function FieldStatus({ id, value, onChange, guide }: {
  id: string; value: unknown; onChange: (id: string, val: string) => void; guide?: GuideContent
}) {
  const [helpOpen, setHelpOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!helpOpen) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setHelpOpen(false) }
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setHelpOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onEsc)
    }
  }, [helpOpen])

  const v = (value as string) || ''
  const helpContent = guide ?? {
    title: 'Need help with this question?',
    source: '',
    body: ['Take a moment. There\'s no perfect answer — write what feels true right now and revise later.', 'Try writing one short sentence first. Then expand. Or skip it and come back after a related step.'],
  }

  return (
    <div className="field-status" ref={ref}>
      <button type="button" className={`fs-btn fs-pending${v === 'pending' ? ' on' : ''}`}
        onClick={() => onChange(id, v === 'pending' ? '' : 'pending')} title="No answer yet">
        <span className="fs-dot"></span>No answer yet
      </button>
      <button type="button"
        className={`fs-btn fs-help${v === 'help' ? ' on' : ''}${helpOpen ? ' open' : ''}`}
        onClick={() => { onChange(id, v === 'help' ? '' : 'help'); setHelpOpen(o => !o) }} title="Almost there">
        <span className="fs-dot"></span>Almost there
      </button>
      <button type="button" className={`fs-btn fs-ready${v === 'ready' ? ' on' : ''}`}
        onClick={() => onChange(id, v === 'ready' ? '' : 'ready')} title="Ready to go">
        <span className="fs-dot"></span>Ready to go
      </button>
      {helpOpen && (
        <div className="fs-help-pop" role="dialog">
          <div className="fs-help-title">{helpContent.title}</div>
          <div className="fs-help-body">{(helpContent.body ?? []).map((p, i) => <p key={i}>{p}</p>)}</div>
          <button className="fs-help-close" onClick={() => setHelpOpen(false)}>Close</button>
        </div>
      )}
    </div>
  )
}

export function TextField({ field, value, onChange, statusValue }: {
  field: NonNullable<StepDef['fields']>[0]; value: unknown; onChange: (id: string, val: unknown) => void; statusValue: unknown
}) {
  const statusId = field.id + '_status'
  return (
    <div className="field">
      <div className="field-label-row">
        <label className="field-label">{field.label}</label>
        {field.guide && <GuideButton guide={field.guide} />}
      </div>
      {field.help && <div className="field-help">{field.help}</div>}
      {field.kind === 'textarea' ? (
        <textarea className="textarea" rows={field.rows ?? 4}
          value={(value as string) || ''}
          onChange={e => onChange(field.id, e.target.value)} />
      ) : (
        <input type="text" className="input"
          value={(value as string) || ''}
          onChange={e => onChange(field.id, e.target.value)} />
      )}
      <FieldStatus id={statusId} value={statusValue}
        onChange={(id, val) => onChange(id, val)} guide={field.guide} />
    </div>
  )
}

export function ScoreSlider({ id, label, frame, value, onChange, guide }: {
  id: string; label: string; frame: string; value: unknown; onChange: (id: string, val: number) => void; guide?: GuideContent
}) {
  const v = (value as number) ?? 5
  return (
    <div className="slider-row">
      <div className="slider-meta">
        <div className="slider-q">
          <span>{label}</span>
          {guide && <GuideButton guide={guide} />}
        </div>
        <div className="slider-track-wrap">
          <input type="range" className="slider" min="0" max="10" step="1" value={v}
            onChange={e => onChange(id, parseInt(e.target.value, 10))} />
          <div className="slider-scale">
            <span>Not yet</span>
            <span>{frame}</span>
            <span>Solid</span>
          </div>
        </div>
      </div>
      <div className="slider-value">{v}</div>
    </div>
  )
}

export function Checklist({ items, values, onChange, onField }: {
  items: NonNullable<StepDef['checklist']>; values: Values;
  onChange: (id: string, val: unknown) => void; onField: (id: string, val: unknown) => void
}) {
  return (
    <ul className="checklist">
      {items.map(it => {
        const checked = !!values[it.id]
        const noteId = it.id + '_note'
        const noteVal = (values[noteId] as string) || ''
        return (
          <li key={it.id} className={`check-item${checked ? ' checked' : ''}`}>
            <div className="check-item-head">
              <div className="check-row" onClick={() => onChange(it.id, !checked)}>
                <div className="check-box"></div>
                <div className="check-text">{it.text}</div>
              </div>
              {it.guide && <GuideButton guide={it.guide} />}
            </div>
            <textarea className="check-note" rows={2} value={noteVal}
              placeholder="Notes, evidence, or how this is handled…"
              onChange={e => onField(noteId, e.target.value)}
              onClick={e => e.stopPropagation()} />
          </li>
        )
      })}
    </ul>
  )
}

export function FrameworkTags({ items }: { items: string[] }) {
  return (
    <div className="framework-tags">
      {items.map((line, i) => {
        const fw = line.split(':')[0].trim().toLowerCase()
        return <span key={i} className={`fw-tag ${fw}`}>{line}</span>
      })}
    </div>
  )
}

export function Crumb({ items }: { items: string[] }) {
  return (
    <div className="crumb">
      {items.map((it, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="crumb-sep">/</span>}
          <span>{it}</span>
        </React.Fragment>
      ))}
    </div>
  )
}
