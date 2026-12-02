'use client'

/**
 * The signature on the agreements (Finish booking, the screen with "I agree"; Sonia, 29 Nov 2026): the guest types
 * their full name and signs with a finger, a pen or a mouse. Gives back the name and the drawing as a PNG data URL
 * (null until there's enough ink to be a signature, so a stray tap doesn't count). Clear starts again.
 */
import { useEffect, useRef, useState } from 'react'
import { dayAt } from '../lib/show'

export interface Signature { name: string; image: string | null }

const HEIGHT = 160
// Less ink than this (in CSS pixels drawn) is a tap, not a signature
const MIN_INK = 60

export function SignatureBox({ value, onChange, disabled = false }: { value: Signature; onChange: (s: Signature) => void; disabled?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const ink = useRef(0)
  // Any mark at all: the hint goes and Clear shows (a signature still needs MIN_INK)
  const [started, setStarted] = useState(false)
  // Size the drawing to the box (sharp on retina screens); only while empty, so a resize never loses a signature
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const fit = () => {
      if (ink.current > 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = c.clientWidth
      c.width = Math.round(w * dpr); c.height = Math.round(HEIGHT * dpr)
      const g = c.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2.4; g.strokeStyle = '#14171c'
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(c)
    return () => ro.disconnect()
  }, [])

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setStarted(true)
    const p = at(e)
    last.current = p
    const g = e.currentTarget.getContext('2d')!
    g.beginPath(); g.arc(p.x, p.y, 1.2, 0, Math.PI * 2); g.fillStyle = '#14171c'; g.fill()
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!last.current || disabled) return
    const p = at(e), q = last.current
    const g = e.currentTarget.getContext('2d')!
    g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(p.x, p.y); g.stroke()
    ink.current += Math.hypot(p.x - q.x, p.y - q.y)
    last.current = p
  }

  function up() {
    if (!last.current) return
    last.current = null
    if (ink.current >= MIN_INK && canvas.current) {
      onChange({ ...value, image: canvas.current.toDataURL('image/png') })
    }
  }

  function clear() {
    const c = canvas.current
    if (!c) return
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    ink.current = 0
    setStarted(false)
    onChange({ ...value, image: null })
  }

  return (
    <div className="sig">
      <label className="sb-q" htmlFor="sig-name"><span className="sb-ask">Your full name</span></label>
      <input id="sig-name" className="v4-input" value={value.name} disabled={disabled} maxLength={200} autoComplete="name"
        onChange={e => onChange({ ...value, name: e.target.value })} placeholder="First and last name" />
      <div className="sb-q"><span className="sb-ask">Your signature</span></div>
      <div className="sig-pad">
        <canvas ref={canvas} style={{ height: HEIGHT }} aria-label="Sign here with your finger or mouse" role="img"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        {!started && <span className="sig-hint" aria-hidden="true">Sign here with your finger or mouse</span>}
        <span className="sig-line" aria-hidden="true" />
      </div>
      {started && !disabled && <button type="button" className="sp-quiet sig-clear" onClick={clear}>Clear and sign again</button>}
    </div>
  )
}

/** The signature as it was kept, once agreed: the name and the date, read only */
export function Signed({ name, at }: { name: string | null; at: string }) {
  return <p className="sb-note sig-done">Signed{name ? ` by ${name}` : ''} on {dayAt(at)} {at.slice(0, 4)}.</p>
}
