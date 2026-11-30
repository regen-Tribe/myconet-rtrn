'use client'

/**
 * A choice remembered on this device (localStorage), read without a flash or a hydration mismatch: the server and the
 * first paint see `fallback`, then the stored value. Writes tell every reader in the tab.
 */
import { useCallback, useSyncExternalStore } from 'react'

const EVENT = 'stays-stored'
const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn)
  window.addEventListener('storage', fn)
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener('storage', fn) }
}

export function useStored(key: string, fallback: string | null = null): [string | null, (v: string) => void] {
  const value = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(key) } catch { return null } }, () => null) ?? fallback
  const set = useCallback((v: string) => {
    try { localStorage.setItem(key, v) } catch { /* private mode */ }
    window.dispatchEvent(new Event(EVENT))
  }, [key])
  return [value, set]
}

const never = () => () => {}
/** False on the server and the first paint, true once the browser has the stored choices: draw a remembered layout
 *  only then, so saved columns and widths don't draw the defaults first and jump */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false)
}

/** A media query, false on the server (e.g. a phone: `(max-width: 600px)`) */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    fn => { const m = window.matchMedia(query); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn) },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
