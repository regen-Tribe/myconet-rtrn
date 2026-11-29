import Link from 'next/link'
import { people, type OnSitePerson, type TierCounts } from '@/core/lib/tiers'
import './tiers.css'

/**
 * The two numbers everyone may see (member tiers, core/lib/tiers.ts): people on site now, and members. For
 * visitors, explorers and guests this is all of Members; `action` says how they get further.
 */
export function TierNumbers({ counts, action }: { counts: TierCounts; action?: React.ReactNode }) {
  return (
    <section className="tr-numbers v4-card" aria-label="The community in numbers">
      <div className="tr-numbers__row">
        <p><b>{counts.onSite}</b><span>{counts.onSite === 1 ? 'person' : 'people'} on site now</span></p>
        <p><b>{counts.members}</b><span>{counts.members === 1 ? 'member' : 'members'}</span></p>
      </div>
      {action && <div className="tr-numbers__action">{action}</div>}
    </section>
  )
}

/**
 * Who is on site now, as the database lets you see them: shown people with their photo and profile, hidden people
 * by name (and photo, when you're on site too), never a link to a hidden profile. `compact` is the Dashboard's
 * row of faces; otherwise a list for Members.
 */
export function OnSiteNow({ list, total, compact, id }: { list: OnSitePerson[]; total: number; compact?: boolean; id?: string }) {
  if (!list.length) return null
  const more = Math.max(0, total - list.length)
  if (compact) {
    const faces = list.slice(0, 8)
    return (
      <Link href="/members#on-site" className="tr-faces v4-card" aria-label={`${people(total)} on site now: see who`}>
        <span className="tr-faces__eye">On site now</span>
        <span className="tr-faces__row" aria-hidden="true">
          {faces.map((p, i) => <Face key={p.id ?? `${p.name}-${i}`} p={p} />)}
          {list.length > faces.length && <span className="v4-avatar tr-face tr-face--more">+{list.length - faces.length}</span>}
        </span>
        <span className="tr-faces__n">{people(total)}{more > 0 ? `, ${more} of them children` : ''}</span>
      </Link>
    )
  }
  return (
    <section className="tr-onsite" id={id} aria-labelledby="tr-onsite-h">
      <h2 id="tr-onsite-h" className="tr-h2">On site now <span>{total}</span></h2>
      <ul className="tr-onsite__list">
        {list.map((p, i) => {
          const body = (
            <>
              <Face p={p} />
              <span className="tr-onsite__name">{p.name}{p.you && <small> · you</small>}</span>
            </>
          )
          return (
            <li key={p.id ?? `${p.name}-${i}`}>
              {p.username ? <Link href={`/u/${p.username}`} className="tr-onsite__row">{body}</Link> : <span className="tr-onsite__row">{body}</span>}
            </li>
          )
        })}
      </ul>
      {more > 0 && <p className="tr-onsite__more">and {more === 1 ? 'one child' : `${more} children`}</p>}
    </section>
  )
}

function Face({ p }: { p: OnSitePerson }) {
  return p.avatar
    ? <img loading="lazy" decoding="async" src={p.avatar} alt="" className="v4-avatar tr-face" />
    : <span className="v4-avatar tr-face">{p.name.slice(0, 1).toUpperCase()}</span>
}
