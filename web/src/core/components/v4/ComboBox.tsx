'use client'

/**
 * A v4 dropdown with search (Sonia, 28 Nov: "general dropdown design can be much better"), in place of the browser's own
 * grey menu. The closed field is a button showing the choice; open, a search box over a list (grouped when not
 * searching). Keyboard: arrows move, Enter picks, Escape closes; roles follow the WAI-ARIA combobox with a listbox. On a
 * phone (under 640px) the list opens as a bottom sheet. First used by booking's country code; any native select with a
 * long list can switch to it.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from './index'
import './combobox.css'

export interface ComboOption {
  value: string
  label: string
  /** Shown at the end of the row, e.g. "+506" */
  hint?: string
  /** Shown before the label, e.g. a flag */
  lead?: React.ReactNode
  /** Its group's heading, shown when not searching */
  group?: string
  /** More words that find it when searching */
  keywords?: string
}

export function ComboBox({ options, value, onChange, label, searchLabel = 'Search', renderValue, disabled = false, className }: {
  options: ComboOption[]
  value: string
  onChange: (value: string) => void
  /** What the field is, for screen readers and the sheet's title */
  label: string
  searchLabel?: string
  /** The closed field; default: the lead and the label */
  renderValue?: (o: ComboOption | undefined) => React.ReactNode
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const chosen = options.find(o => o.value === value)

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^\+/, '')
    if (!t) return options
    return options.filter(o => `${o.label} ${o.hint ?? ''} ${o.keywords ?? ''}`.toLowerCase().replace(/\+/g, '').includes(t))
  }, [options, q])

  // Opening puts the current choice under the cursor and the focus in the search box
  useEffect(() => {
    if (!open) return
    const i = Math.max(0, options.findIndex(o => o.value === value))
    setTimeout(() => { input.current?.focus(); list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'center' }) }, 0)
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  useEffect(() => { list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active])

  function openList() { setActive(Math.max(0, options.findIndex(o => o.value === value))); setOpen(true) }
  function close(refocus = true) { setOpen(false); setQ(''); if (refocus) trigger.current?.focus() }
  function pick(o: ComboOption | undefined) { if (!o) return; onChange(o.value); close() }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(shown.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(shown.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'Tab') close(false)
  }

  const searching = !!q.trim()
  let lastGroup: string | undefined
  return (
    <div ref={box} className={`cb${open ? ' cb--open' : ''}${className ? ` ${className}` : ''}`}>
      <button ref={trigger} type="button" className="cb-field" disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${label}: ${chosen ? `${chosen.label}${chosen.hint ? ` ${chosen.hint}` : ''}` : 'none'}`}
        onClick={() => (open ? close() : openList())}
        onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openList() } }}>
        {renderValue ? renderValue(chosen) : <>{chosen?.lead}<span>{chosen?.label ?? label}</span></>}
        <Icon name="down" size={16} />
      </button>
      {open && <>
        <button type="button" className="cb-scrim" aria-label="Close" tabIndex={-1} onClick={() => close()} />
        <div className="cb-pop" role="dialog" aria-label={label}>
          <div className="cb-pop__head">
            <b>{label}</b>
            <button type="button" className="cb-pop__x" aria-label="Close" onClick={() => close()}><Icon name="x" size={18} /></button>
          </div>
          <label className="cb-search">
            <Icon name="search" size={16} />
            <input ref={input} value={q} placeholder={searchLabel} aria-label={searchLabel} role="combobox" aria-expanded="true"
              aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={shown[active] ? `${id}-o${active}` : undefined}
              onChange={e => { setQ(e.target.value); setActive(0) }} onKeyDown={onKey} />
          </label>
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="cb-list">
            {shown.length === 0 && <li className="cb-none" role="presentation">Nothing found</li>}
            {shown.map((o, i) => {
              const head = !searching && o.group && o.group !== lastGroup
              lastGroup = o.group
              return (
                <li key={o.value} role="presentation">
                  {head && <span className="cb-group">{o.group}</span>}
                  <div id={`${id}-o${i}`} data-i={i} role="option" aria-selected={o.value === value}
                    className={`cb-opt${i === active ? ' cb-opt--active' : ''}${o.value === value ? ' cb-opt--on' : ''}`}
                    onMouseEnter={() => setActive(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(o)}>
                    {o.lead}<span className="cb-opt__label">{o.label}</span>{o.hint && <small>{o.hint}</small>}
                    {o.value === value && <Icon name="check" size={16} />}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </>}
    </div>
  )
}
