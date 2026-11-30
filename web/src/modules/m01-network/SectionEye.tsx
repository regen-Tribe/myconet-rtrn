'use client'
/**
 * The eye on each Edit profile tab (SECTION_VISIBILITY; Sonia, 28 Nov 2026): a button with who sees this section
 * now, and under it, when tapped, a small bar with the four levels and one line on who that means. A tap saves.
 * "You and <community>" has no choices: its eye says Team and explains.
 */
import { Icon } from '@/core/components/v4'
import { COMMUNITY_NAME } from '@/core/lib/instance'
import { LEVELS, LEVELS_FOR, type Level, type SectionKey } from '@/core/lib/public-profile'
import './section-eye.css'

export function EyeButton({ level, fixed = false, open, onToggle }: { level: Level | null; fixed?: boolean; open: boolean; onToggle: () => void }) {
  const l = LEVELS.find(x => x.id === level)
  const word = fixed ? 'Team' : l?.short ?? 'Members'
  return (
    <button type="button" className={`se-eye${open ? ' se-eye--open' : ''}`} aria-expanded={open} onClick={onToggle}
      aria-label={`Who sees this: ${fixed ? 'you and the team' : l?.label ?? 'Members'}`}>
      <Icon name={fixed || level === 'only_me' ? 'lock' : 'eye'} size={16} />
      <span className="se-eye__who">Who sees this:</span>{word}<Icon name={open ? 'up' : 'down'} size={14} />
    </button>
  )
}

export function EyeBar({ section, level, shownToMembers, saving, saved, onPick }: {
  section: SectionKey | 'you'; level: Level | null; shownToMembers: boolean; saving: boolean; saved: boolean
  onPick: (l: Level) => void
}) {
  if (section === 'you') {
    return (
      <div className="se-bar" role="note">
        <p className="se-bar__line"><Icon name="lock" size={16} />Only you and the team: admins and whoever hosts guests. The kitchen sees diet and allergies. Never on your profile.</p>
      </div>
    )
  }
  const options = LEVELS_FOR(section)
  const now = LEVELS.find(x => x.id === level)
  const capped = !shownToMembers && (level === 'anyone' || level === 'members')
  return (
    <div className="se-bar">
      <div className="se-bar__opts" role="radiogroup" aria-label="Who sees this" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
        {options.map(o => (
          <button key={o.id} type="button" role="radio" aria-checked={o.id === level} className={`se-opt${o.id === level ? ' se-opt--on' : ''}`}
            disabled={saving} onClick={() => onPick(o.id)}>
            <Icon name={o.icon} size={18} /><span>{o.label}</span>
          </button>
        ))}
      </div>
      <p className="se-bar__line">
        {capped
          ? `You’re not shown to other members, so for now only people on site with you see this.`
          : now ? `${now.line}.` : ''}
        {section === 'growth' && !capped && ' Growth is never public.'}
        {saved && <b className="se-bar__saved"> Saved</b>}
      </p>
      {capped && <p className="se-bar__line se-bar__line--small">Turn on “Show me to other members” to reach everyone in {COMMUNITY_NAME}.</p>}
    </div>
  )
}
