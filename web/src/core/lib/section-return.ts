/**
 * Where to come back to in a menu section: the section page's address with its filters (?circle=…&role=…), kept for
 * this browser tab. A page that keeps its filters in the address calls rememberSectionUrl() whenever they change; the
 * top bar's back arrow and a page's own "← Operations" link use sectionUrl() instead of the bare section address.
 *
 * Protopia's Operations board review, 28 Nov: "when i am going into a task full page and come back with an arrow to
 * master board it unclicks my choices for filtering". The arrow went back through the browser only when it knew the
 * last page; otherwise (a page opened in a new load, or the same task opened twice) it went to plain /operations.
 */
const KEY = (path: string) => `myconet:section-url:${path}`

/** Keep the current address (path and query) as the way back to this section page */
export function rememberSectionUrl() {
  if (typeof window === 'undefined') return
  try { window.sessionStorage.setItem(KEY(window.location.pathname), window.location.pathname + window.location.search) } catch { /* private mode */ }
}

/** The address to come back to for a section page, with its filters if this tab has been there */
export function sectionUrl(path: string) {
  if (typeof window === 'undefined') return path
  try {
    const kept = window.sessionStorage.getItem(KEY(path))
    return kept && (kept === path || kept.startsWith(`${path}?`)) ? kept : path
  } catch { return path }
}
