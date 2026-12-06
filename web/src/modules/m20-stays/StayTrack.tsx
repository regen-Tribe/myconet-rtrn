import { STAY_STEPS, type StayPos } from './lib/journey'
import './stay-track.css'

/**
 * Where a stay is, as the booking wizard's segmented track (Sonia, 6 Dec, option C of the stay journey): five bars,
 * done in ink, the current one green when it's the guest's to do and yellow while the team has it. `named` writes the
 * five step names under the bars (the private page, My dashboard); bare, it fits the menu's next step.
 */
export function StayTrack({ pos, named = false, className }: { pos: StayPos; named?: boolean; className?: string }) {
  const label = pos.at >= STAY_STEPS.length ? 'Every step done'
    : `Step ${pos.at + 1} of ${STAY_STEPS.length}: ${STAY_STEPS[pos.at]}${pos.turn === 'me' ? ', yours to do' : pos.turn === 'us' ? ', the team is on it' : ''}`
  return (
    <span className={`stk${named ? ' stk--named' : ''}${className ? ` ${className}` : ''}`} role="img" aria-label={label}>
      {STAY_STEPS.map((name, i) => (
        <span key={name} className={i < pos.at ? 'done' : i === pos.at ? `now now--${pos.turn}` : undefined}>
          <i aria-hidden="true" />{named && <em aria-hidden="true">{name}</em>}
        </span>
      ))}
    </span>
  )
}
