import Link from 'next/link'
import { Icon } from '@/core/components/v4'

export type ResponsibilityItem = {
  path: string; href: string; title: string; summary: string; heldBy: string[]; timeDaily: string | null; timeWeekly: string | null; when: string | null
  /** A role inside a lead's shows who holds it and how many responsibilities it has */
  role?: { responsibilities: number }
}

/**
 * A role's roles and responsibilities, one row each: its name and what it is, the time it takes a day and/or a week
 * (else when it happens). A role also shows who holds it and how many responsibilities it has; a responsibility goes
 * with its role, so it shows a holder only when its own note names one. Used on the circle's Roles & guides tab
 * and on the role's own page.
 */
export default function ResponsibilityList({ items }: { items: ResponsibilityItem[] }) {
  return (
    <div className="v4-list cv4-resps">
      {items.map(r => (
        <Link key={r.path} href={r.href} className="v4-row v4-row--click cv4-resp">
          <span className="v4-row__lead">
            <span className={`v4-tile ${r.role ? 'v4-tile--violet' : 'v4-tile--blue'}`}><Icon name={r.role ? 'badge' : 'list'} /></span>
          </span>
          <span className="v4-row__main">
            <b>{r.title}</b>
            {r.summary && <small className="cv4-resp__what">{r.summary}</small>}
            <span className="cv4-resp__facts">
              {(r.role || r.heldBy.length > 0) && <span><Icon name="user" size={13} />{r.heldBy.length ? r.heldBy.join(', ') : 'Nobody yet'}</span>}
              {r.timeDaily && <span><Icon name="clock" size={13} />{r.timeDaily} a day</span>}
              {r.timeWeekly && <span><Icon name="clock" size={13} />{r.timeWeekly} a week</span>}
              {!r.timeDaily && !r.timeWeekly && r.when && <span><Icon name="clock" size={13} />{r.when}</span>}
              {r.role && <span><Icon name="list" size={13} />{r.role.responsibilities === 1 ? '1 responsibility' : `${r.role.responsibilities} responsibilities`}</span>}
            </span>
          </span>
          <span className="v4-row__trail"><Icon name="right" size={14} /></span>
        </Link>
      ))}
    </div>
  )
}

/** A role's rows: the roles inside it first, then its own responsibilities */
export function roleRows(
  role: { roles: { path: string | null; title: string; summary: string; heldBy: string[]; timeDaily: string | null; timeWeekly: string | null; responsibilities: unknown[] }[]; responsibilities: Omit<ResponsibilityItem, 'href'>[] },
  href: (path: string) => string,
): ResponsibilityItem[] {
  return [
    ...role.roles.filter(r => r.path).map(r => ({
      path: r.path!, href: href(r.path!), title: r.title, summary: r.summary, heldBy: r.heldBy, timeDaily: r.timeDaily, timeWeekly: r.timeWeekly, when: null,
      role: { responsibilities: r.responsibilities.length },
    })),
    ...role.responsibilities.map(r => ({ ...r, href: href(r.path) })),
  ]
}
