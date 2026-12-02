'use client'

/**
 * "Add a photo of you" on Tell us about yourself (Sonia, 28 Nov: "also on the same slide add an option to add a photo").
 * Optional. The browser squares and shrinks it (about 800px, JPEG) before it's kept with the answers; the server checks
 * it again (lib/photo.ts). On a phone the file picker offers the camera or the library. Who sees it follows Who sees
 * you on the next screen ("the photo goes with the name").
 */
import { useRef, useState } from 'react'
import { Icon } from '@/core/components/v4'

const SIDE = 800

/** A centred square, SIDE px, as a JPEG data URL */
async function squareJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url })
    const s = Math.min(img.naturalWidth, img.naturalHeight)
    const side = Math.min(SIDE, s)
    const c = document.createElement('canvas')
    c.width = side; c.height = side
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, side, side)
    return c.toDataURL('image/jpeg', 0.85)
  } finally { URL.revokeObjectURL(url) }
}

export function PhotoPick({ value, current, signedIn, onChange }: {
  /** The photo chosen here (a data URL), or '' */
  value: string
  /** Their profile photo, when signed in */
  current?: string | null
  signedIn: boolean
  onChange: (dataUrl: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const shown = value || current || ''
  async function pick(f: File | undefined) {
    if (!f) return
    setError('')
    if (!f.type.startsWith('image/')) return setError('Choose a photo (an image file).')
    if (f.size > 25 * 1024 * 1024) return setError('That photo is too big. Try another one.')
    setBusy(true)
    try { onChange(await squareJpeg(f)) } catch { setError('That photo could not be read. Try a JPEG or PNG.') } finally { setBusy(false) }
  }
  return (
    <div className="sb-photo">
      <span className="sb-photo__pic">{shown ? <img src={shown} alt="Your photo" /> : <Icon name="camera" size={24} />}</span>
      <span className="sb-photo__txt">
        <b>{signedIn && current && !value ? 'Your profile photo' : 'Add a photo of you'} <small>optional</small></b>
        <small>{signedIn ? 'It becomes your profile photo, shown as your profile allows.' : 'The team sees it. If you share your profile on the next screen, members on site see it with your name.'}</small>
        <span className="sb-photo__btns">
          <button type="button" className="sb-chip" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name={shown ? 'pencil' : 'upload'} size={14} /> {busy ? 'One moment…' : shown ? 'Change' : 'Add a photo'}
          </button>
          {value && <button type="button" className="sb-link" onClick={() => onChange('')}>Remove</button>}
        </span>
        {error && <span className="sb-miss" role="alert">{error}</span>}
      </span>
      <input ref={input} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
