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
