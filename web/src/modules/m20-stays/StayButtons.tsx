import Link from 'next/link'
import { Button, Icon } from '@/core/components/v4'
import type { StayCta } from './lib/my-stay'
import { StayTrack } from './StayTrack'
import './stay-buttons.css'

/**
 * Stay with us as a real button (Sonia, 28 Nov), in one row that never scrolls sideways: the menu's top area, a strip
 * under the top bar on phones. Who sees what: lib/my-stay.ts › stayCta.
 * Someone who hasn't joined and already has a stay sees Your stay and Join the portal.
 *
 * Your stay is one line (Sonia, 6 Dec, option C of the stay journey): with something to do it is the main button and
 * says it ("Pay the rest · $177.50"); otherwise "Your stay · 7–14 Dec" with a dot, yellow while the team has the next
 * move, green once they're coming. `quiet`: the menu's next step already says what to do (core/lib/menu-server.ts), so
 * the button stays light and there's one green thing.
 */
export function StayButtons({ cta, size = 'md', className, quiet = false }: { cta: StayCta; size?: 'sm' | 'md'; className?: string; quiet?: boolean }) {
  const join = cta.who !== 'member'
  const s = cta.stay
  const loud = !!s?.action && !quiet
  return (
    <div className={`stb${join && s ? ' stb--two' : ''}${className ? ` ${className}` : ''}`} role="group" aria-label={join ? 'Join or stay' : 'Your stay'}>
      {join && <Button size={size} icon="users" href="/join">Join the portal</Button>}
      {s
        // Not prefetched: opening /stay/me makes a private link (stay go-live, 6 Dec: 332 links in 8 days)
        ? <Link href="/stay/me" prefetch={false} className={`v4-btn v4-btn--${loud ? 'primary' : 'secondary'}${size === 'sm' ? ' v4-btn--sm' : ''} stb-mine`}
            title={`Your stay${s.line ? `, ${s.line}` : ''}: ${s.action ?? s.status}`}>
            <Icon name="bed" size={size === 'sm' ? 14 : 16} />
            {loud
              ? <span><i className="stb-pre">Your stay · </i>{s.action}</span>
              : <><span>Your stay{s.line && ` · ${s.line}`}</span><i className={`stb-dot stb-dot--${s.tone}`} aria-hidden="true" /></>}
          </Link>
        : <Button size={size} variant={join ? 'secondary' : 'primary'} icon="bed" href="/book">Stay with us</Button>}
    </div>
  )
}

/**
 * Your stay at the top of My dashboard, where there's room for the whole journey (Sonia, 6 Dec, option C): the dates
 * and place, the five steps with their names, where it stands, and the button. Join the portal beside it for a guest
 * who hasn't joined.
 */
export function StayCard({ cta, where }: { cta: StayCta; where: string }) {
  const s = cta.stay
  if (!s) return null
  return (
    <section className="ysc" aria-label="Your stay">
      <p className="ysc__top"><Icon name="bed" size={16} /><b>Your stay</b><span>{where}</span></p>
      {s.pos && <StayTrack pos={s.pos} named />}
      <p className="ysc__now"><i className={`stb-dot stb-dot--${s.tone}`} aria-hidden="true" />{s.status}</p>
      <div className="stb">
        {cta.who !== 'member' && <Button icon="users" href="/join" variant="secondary">Join the portal</Button>}
        <Link href="/stay/me" prefetch={false} className={`v4-btn v4-btn--${s.action ? 'primary' : 'secondary'} stb-mine`}>
          {s.action ? <><span>{s.action}</span><Icon name="right" size={16} /></> : <span>See your stay</span>}
        </Link>
      </div>
    </section>
  )
}
