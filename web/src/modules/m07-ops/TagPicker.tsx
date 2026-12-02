'use client'

import { useState } from 'react'
import { Icon } from '@/core/components/v4'
import './task-window.css'

/** Offered before a community has tags of its own (Protopia's board review, 28 Nov: "shopping list", "research") */
export const STARTER_TAGS = ['Shopping list', 'Research']
export const MAX_TAGS = 10
export const MAX_TAG_LENGTH = 30

/** One spelling per tag: trimmed, single spaces, the first spelling used on the board wins ("research" → "Research") */
export function cleanTag(raw: string, known: string[] = []) {
  const t = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH)
  return known.find(k => k.toLowerCase() === t.toLowerCase()) ?? t
}

/** Eight delicate tints (task-window.css `.tg-c0`–`.tg-c7`), lighter than the status pastels. A tag keeps its tint
 *  everywhere because it comes from its name ("Research" is always the same colour), whatever its spelling's case. */
export const TAG_TINTS = 8
export function tagTint(tag: string) {
  let h = 0
  for (const ch of tag.toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return `tg-c${h % TAG_TINTS}`
}

/** Every tag in use, most used first, then the starter ones */
export function tagSuggestions(rows: { tags?: string[] | null }[]) {
  const count = new Map<string, { name: string; n: number }>()
  for (const r of rows) for (const t of r.tags ?? []) {
    const k = t.toLowerCase(); const e = count.get(k)
    if (e) e.n += 1; else count.set(k, { name: t, n: 1 })
  }
  for (const t of STARTER_TAGS) if (!count.has(t.toLowerCase())) count.set(t.toLowerCase(), { name: t, n: 0 })
  return [...count.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map(x => x.name)
}

/** A task's tags as small pills (cards, list rows, the read-only window) */
export function TagPills({ tags, max = 3 }: { tags?: string[] | null; max?: number }) {
  if (!tags?.length) return null
  return (
    <span className="tg-pills">
      {tags.slice(0, max).map(t => <span key={t} className={`tg-pill ${tagTint(t)}`}>{t}</span>)}
      {tags.length > max && <span className="tg-pill tg-pill--more">+{tags.length - max}</span>}
    </span>
  )
}

/**
 * Pick a task's tags: the chosen ones as pills (× to drop), then a box to type a new one or pick one already used on the
 * board. Enter or a comma adds what's typed.
 */
export function TagPicker({ id, value, onChange, suggestions }: {
  id?: string
  value: string[]
  onChange: (tags: string[]) => void
  suggestions: string[]
}) {
  const [text, setText] = useState('')
  const has = (t: string) => value.some(v => v.toLowerCase() === t.toLowerCase())
  function add(raw: string) {
    const t = cleanTag(raw, suggestions)
    if (!t || has(t) || value.length >= MAX_TAGS) { setText(''); return }
    onChange([...value, t]); setText('')
  }
  const needle = text.trim().toLowerCase()
  const offer = suggestions.filter(s => !has(s) && (!needle || s.toLowerCase().includes(needle))).slice(0, 8)
  return (
    <div className="tg-picker">
      {value.length > 0 && (
        <div className="tg-chosen">
          {value.map(t => (
            <span key={t} className={`tg-pill tg-pill--on ${tagTint(t)}`}>
              {t}
              <button type="button" aria-label={`Remove the tag ${t}`} onClick={() => onChange(value.filter(v => v !== t))}><Icon name="x" size={12} /></button>
            </span>
          ))}
        </div>
      )}
      {value.length < MAX_TAGS && (
        <input id={id} value={text} maxLength={MAX_TAG_LENGTH} className="v4-input pj5-field tg-input"
          placeholder={value.length ? 'Add another tag' : 'Add a tag, e.g. Shopping list'}
          onChange={e => { const v = e.target.value; if (v.endsWith(',')) add(v.slice(0, -1)); else setText(v) }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); if (text.trim()) add(text) }
            else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
          }}
          onBlur={() => { if (text.trim()) add(text) }} />
      )}
      {offer.length > 0 && (
        <div className="tg-offer" aria-label="Tags used on the board">
          {offer.map(s => <button key={s} type="button" className={`tg-pill tg-pill--add ${tagTint(s)}`} onMouseDown={e => e.preventDefault()} onClick={() => add(s)}><Icon name="plus" size={12} />{s}</button>)}
        </div>
      )}
    </div>
  )
}
