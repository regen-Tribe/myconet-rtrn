import { Button } from '@/core/components/v4'
import type { StayCta } from './lib/my-stay'
import './stay-buttons.css'

/**
 * Stay with us as a real button (Sonia, 28 Nov), in one row that never scrolls sideways: the menu's top area, a strip
 * under the top bar on phones, the top of the Dashboard. Who sees what: lib/my-stay.ts › stayCta.
 * Someone who hasn't joined and already has a stay sees Your stay and Join the portal.
 */
export function StayButtons({ cta, size = 'md', className }: { cta: StayCta; size?: 'sm' | 'md'; className?: string }) {
  const join = cta.who !== 'member'
  return (
    <div className={`stb${className ? ` ${className}` : ''}`} role="group" aria-label={join ? 'Join or stay' : 'Your stay'}>
      {join && <Button size={size} icon="users" href="/join">Join the portal</Button>}
      {cta.stay
        // Where it stands, in guest words (stayTag): a tag in the button; Finish your booking is the main button.
        // On a phone the dates go first when it's tight; where the tag still doesn't fit it goes under, never cut
        ? <Button size={size} variant={cta.stay.tone === 'act' ? 'primary' : 'secondary'} icon="bed" href="/stay/me" className="stb-mine">
            <span className="stb-what">Your stay{cta.stay.line && <i className="stb-dates"> · {cta.stay.line}</i>}</span><b className={`stb-tag stb-tag--${cta.stay.tone}`}>{cta.stay.tag}</b>
          </Button>
        : <Button size={size} variant={join ? 'secondary' : 'primary'} icon="bed" href="/book">Stay with us</Button>}
    </div>
  )
}
