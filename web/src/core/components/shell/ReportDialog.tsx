'use client'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ModalShell } from '@/core/components/ModalShell'
import { Button } from '@/core/components/v4'

/**
 * Report a bug (the menu under your name in the top bar): a bug or a feature request, with a picture of the screen
 * as it was when they clicked, so the team sees what they mean. Saved by /api/reports; admins read it in
 * Admin › Reports. The person sees the picture first and can leave it out.
 */

/** A picture of what's on screen now (the visible part, scrolled as it is). Null when the browser can't. */
export async function captureScreen(): Promise<string | null> {
  try {
    const { domToJpeg } = await import('modern-screenshot')
    const W = window.innerWidth, H = window.innerHeight
    // Only what's in view is copied: a box off screen keeps its size but not its contents, so the layout and the
    // scroll stay right (a full board took 10 s, this takes 2 s)
    const offScreen = new WeakMap<Element, boolean>()
    const isOff = (el: Element) => {
      let off = offScreen.get(el)
      if (off === undefined) {
        const r = el.getBoundingClientRect()
        off = el !== document.body && (r.width > 0 || r.height > 0)
          && (r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W)
          && getComputedStyle(el).position !== 'fixed'
        offScreen.set(el, off)
      }
      return off
    }
    const shot = (scale: number, quality: number) => domToJpeg(document.body, {
      width: W,
      height: H,
      filter: node => !(node instanceof HTMLElement && node.dataset.noScreenshot !== undefined) && (!node.parentElement || !isOff(node.parentElement)),
      scale, quality,
      backgroundColor: getComputedStyle(document.body).backgroundColor || '#ffffff',
      timeout: 8000,
      features: { restoreScrollPosition: true },
    })
    let url = await shot(Math.min(window.devicePixelRatio || 1, 1.5), 0.75)
    // The server takes up to 3 MB; a very large screen gets a smaller picture
    if (url.length > 3_800_000) url = await shot(1, 0.6)
    return url.length > 3_800_000 ? null : url
  } catch {
    return null
  }
}

// Drawn on the page itself, not inside the top bar: the bar is its own layer, under the phone tab bar
/** While the picture is taken (a second or two): a note at the bottom, left out of the picture itself */
export function Capturing() {
  return (
    <div data-no-screenshot="" role="status" style={{ position: 'fixed', inset: 0, zIndex: 9998, cursor: 'progress', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 24, pointerEvents: 'auto' }}>
      <span style={{ background: 'var(--ink, #111317)', color: '#fff', fontSize: 13, fontWeight: 600, borderRadius: 999, padding: '10px 16px', boxShadow: '0 8px 24px rgba(0,0,0,.18)' }}>
        Taking a picture of your screen…
      </span>
    </div>
  )
}

export default function ReportDialog(props: { screenshot: string | null; onClose: () => void }) {
  return createPortal(<Dialog {...props} />, document.body)
}

function Dialog({ screenshot, onClose }: { screenshot: string | null; onClose: () => void }) {
  const [kind, setKind] = useState<'bug' | 'feature'>('bug')
  const [message, setMessage] = useState('')
  const [withShot, setWithShot] = useState(!!screenshot)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')

  async function send() {
    if (!message.trim()) { setError(kind === 'bug' ? 'Say what went wrong.' : 'Say what you would like.'); return }
    setState('sending'); setError('')
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind, message,
        page: window.location.pathname + window.location.search,
        browser: `${navigator.userAgent} · ${window.innerWidth}×${window.innerHeight}`,
        screenshot: withShot ? screenshot : null,
      }),
    }).catch(() => null)
    if (res?.ok) { setState('sent'); return }
    const body = await res?.json().catch(() => null) as { error?: string } | null
    setError(body?.error ?? 'It didn’t send. Check your connection and try again.')
    setState('idle')
  }

  if (state === 'sent') {
    return (
      <ModalShell title="Thank you" onClose={onClose} maxWidth={440}>
        <div className="v4-modal">
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--ink-2)' }}>
            {kind === 'bug' ? 'The team has your report and will look at it.' : 'The team has your idea and will look at it.'}
          </p>
          <div className="v4-modal__foot"><Button onClick={onClose}>Close</Button></div>
        </div>
      </ModalShell>
    )
  }

  return (
    <ModalShell title="Report a bug" onClose={onClose} maxWidth={520}>
      <div className="v4-modal">
        <div className="v4-seg" role="radiogroup" aria-label="What is it?" style={{ boxShadow: 'inset 0 0 0 1px var(--rule)', justifySelf: 'start' }}>
          <button type="button" role="radio" aria-checked={kind === 'bug'} className={kind === 'bug' ? 'on' : ''} onClick={() => setKind('bug')}>Something’s wrong</button>
          <button type="button" role="radio" aria-checked={kind === 'feature'} className={kind === 'feature' ? 'on' : ''} onClick={() => setKind('feature')}>Feature request</button>
        </div>

        <label className="v4-field">
          <span>{kind === 'bug' ? 'What happened, and what did you expect?' : 'What would you like the portal to do?'}</span>
          <textarea className="v4-input" rows={4} maxLength={4000} autoFocus value={message} onChange={e => setMessage(e.target.value)}
            placeholder={kind === 'bug' ? 'I clicked Save and nothing happened…' : 'It would help if…'} />
        </label>

        {screenshot ? (
          <div className="v4-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', cursor: 'pointer' }}>
              <input type="checkbox" checked={withShot} onChange={e => setWithShot(e.target.checked)} />
              Send this picture of your screen
            </label>
            <img src={screenshot} alt="Your screen when you clicked Report a bug"
              style={{ display: 'block', maxWidth: '100%', maxHeight: 220, width: 'auto', justifySelf: 'start', borderRadius: 10, border: '1px solid var(--rule)', opacity: withShot ? 1 : 0.35, transition: 'opacity 150ms' }} />
            <small style={{ marginLeft: 0 }}>Only admins see it.</small>
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-4)' }}>Your browser couldn’t take a picture of the screen; your words and the page you’re on are sent.</p>
        )}

        {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--red-ink, #ae3a35)' }}>{error}</p>}

        <div className="v4-modal__foot">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={send} disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</Button>
        </div>
      </div>
    </ModalShell>
  )
}
