'use client'

/**
 * A place's photo at the size it's shown (the re-test, 29 Nov: the 1600px originals were loaded for 150px cards, so the
 * cards and the summary stayed grey for seconds). Next's image endpoint makes the smaller copies: `next dev` itself,
 * and on Cloudflare the Worker's IMAGES binding (wrangler.jsonc, OpenNext). Only the community's own storage is allowed
 * (next.config.ts remotePatterns); if a smaller copy can't be had, the original loads instead.
 */
import type { SyntheticEvent } from 'react'

// A card is at most 330px wide, so 640px is sharp on a 2x screen; never the 1600px original
const WIDTHS = [256, 384, 640]
const at = (src: string, w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`

export function Thumb({ src, sizes, alt = '', className }: { src: string; sizes: string; alt?: string; className?: string }) {
  if (!/^https:\/\//.test(src)) return <img src={src} alt={alt} className={className} />
  const original = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    if (img.dataset.original) return
    img.dataset.original = '1'
    img.removeAttribute('srcset')
    img.src = src
  }
  return <img src={at(src, 384)} srcSet={WIDTHS.map(w => `${at(src, w)} ${w}w`).join(', ')} sizes={sizes} alt={alt}
    className={className} decoding="async" onError={original} />
}
