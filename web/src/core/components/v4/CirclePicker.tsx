'use client'

/**
 * Choose one circle, each shown with its seal (Protopia's board review, 28 Nov: "circles anywhere should show up with
 * our custom icons"). A native select can't show the seals, so this is a button with a list, in the people picker's
 * look. Same values as a select: '' for no circle (when `allowEmpty`), else the circle's slug.
 *
 * `size="sm"` is the compact field for table rows and toolbars. The list is put on <body> under (or above) the field,
 * so a table, a scrolling window or a card with hidden overflow never cuts it. Keyboard: arrows, Home/End, Enter or
 * Space picks, Escape closes. Styles: circle-picker.css. First used in the task windows (M07); on /design.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './index'
import { CircleSeal } from './CircleSeal'
import { useCircles } from '@/core/components/CirclesProvider'
import './circle-picker.css'

type Place = { left: number; width: number; top?: number; bottom?: number; maxHeight: number }

export function CirclePicker({
  id, value, onChange, emptyLabel = 'No circle', allowEmpty = true, label = 'Circle', size = 'md', disabled = false,
  isAllowed, notAllowedTitle, slugs, className, style,
}: {
  id?: string
  value: string
  onChange: (slug: string) => void
  /** The empty row's words ("No circle", "All circles", "Choose a circle…") */
  emptyLabel?: string
  /** Offer the empty row. Without it, an empty value still shows `emptyLabel` until a circle is picked */
  allowEmpty?: boolean
  /** What the field is, for screen readers (when no <label htmlFor> names it) */
  label?: string
  size?: 'md' | 'sm'
  disabled?: boolean
  /** Circles shown but not choosable (e.g. only the circles you lead) */
  isAllowed?: (slug: string) => boolean
  notAllowedTitle?: string
  /** Only these circles, in this order (default: every circle) */
  slugs?: readonly string[]
  className?: string
  style?: React.CSSProperties
}) {
  const circles = useCircles()
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [place, setPlace] = useState<Place | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)

  const rows = [...(allowEmpty ? [''] : []), ...(slugs ?? circles.slugs)]
  const ok = (slug: string) => !slug || !isAllowed || isAllowed(slug)
  const sm = size === 'sm'
  const listId = `${id ?? 'cp'}-list`

  // Under the field, or above it when there's more room there; as wide as the field, at least 260px, inside the screen
  const measure = () => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const vw = window.innerWidth, vh = window.innerHeight, gap = 6
    // (on a phone the tab bar covers the bottom of the screen: the list stops above it)
    const tabbar = parseFloat(getComputedStyle(btn.current!).getPropertyValue('--tabbar-h')) || 0
    const width = Math.min(Math.max(r.width, 260), vw - 16)
    const left = Math.min(Math.max(8, r.left), vw - width - 8)
    const below = vh - tabbar - r.bottom - gap - 8, above = r.top - gap - 8
    setPlace(below >= 220 || below >= above
      ? { left, width, top: r.bottom + gap, maxHeight: Math.min(320, below) }
      : { left, width, bottom: vh - r.top + gap, maxHeight: Math.min(320, above) })
  }
  useLayoutEffect(() => { if (open) measure() }, [open])

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      const t = e.target as Node
      if (!btn.current?.contains(t) && !pop.current?.contains(t)) setOpen(false)
    }
    // A scroll outside the list (the page, a window) closes it, as a select does
    const scroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', measure)
    setTimeout(() => list.current?.focus(), 0)
    return () => {
      document.removeEventListener('mousedown', away)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', measure)
    }
  }, [open])
  // Keep the highlighted row in view while moving with the keys
  useEffect(() => { if (open) list.current?.children[hi]?.scrollIntoView({ block: 'nearest' }) }, [hi, open, place])

  function show(next: boolean) {
    if (next) setHi(Math.max(0, rows.indexOf(value)))
    setOpen(next)
    if (!next) btn.current?.focus()
  }
  function pick(slug: string) {
    if (!ok(slug)) return
    if (slug !== value) onChange(slug)
    show(false)
  }
  function step(from: number, dir: 1 | -1) {
    for (let i = from + dir; i >= 0 && i < rows.length; i += dir) if (ok(rows[i])) return i
    return from
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); show(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => step(h, 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => step(h, -1)) }
    else if (e.key === 'Home') { e.preventDefault(); setHi(step(-1, 1)) }
    else if (e.key === 'End') { e.preventDefault(); setHi(step(rows.length, -1)) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(rows[hi]) }
    else if (e.key === 'Tab') setOpen(false)
  }

  const has = !!value && circles.has(value)
  const seal = sm ? 18 : 22
  const empty = (px: number) => (
    <span className="cp-none-mark" style={{ width: px, height: px }}><Icon name="circles" size={Math.round(px * .55)} /></span>
  )
  return (
    <div className={`cp${sm ? ' cp--sm' : ''}${className ? ` ${className}` : ''}`} style={style}>
      <button ref={btn} type="button" id={id} className={`cp-btn${open ? ' on' : ''}`} disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={id ? undefined : `${label}: ${has ? circles.meta(value).label : emptyLabel}`}
        onClick={() => show(!open)}
        onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(true) } }}>
        {has ? <CircleSeal slug={value} size={seal} /> : empty(seal)}
        <span className={`cp-name${has ? '' : ' cp-name--empty'}`}>{has ? circles.meta(value).label : emptyLabel}</span>
        <Icon name="down" size={sm ? 14 : 16} />
      </button>
      {open && place && createPortal(
        <div ref={pop} className="cp-pop" style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom }}>
          <ul ref={list} id={listId} tabIndex={-1} role="listbox" aria-label={label} className="cp-list" onKeyDown={onKey}
            style={{ maxHeight: place.maxHeight }} aria-activedescendant={`${listId}-${hi}`}>
            {rows.map((slug, i) => {
              const can = ok(slug)
              return (
                <li key={slug || 'none'} id={`${listId}-${i}`} role="option" aria-selected={slug === value} aria-disabled={!can || undefined}
                  title={can ? undefined : notAllowedTitle}
                  className={`cp-row${i === hi ? ' hi' : ''}${slug === value ? ' on' : ''}${can ? '' : ' off'}`}
                  onMouseEnter={() => can && setHi(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(slug)}>
                  {slug ? <CircleSeal slug={slug} size={24} /> : empty(24)}
                  <span className="cp-row-name">{slug ? circles.meta(slug).label : emptyLabel}</span>
                  {slug === value && <Icon name="check" size={16} />}
                </li>
              )
            })}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  )
}
