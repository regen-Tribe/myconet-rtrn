'use client'

/**
 * One summary of a stay request, the same in Check and send and on the private page once it's sent (Sonia, 28 Nov:
 * "it should be uniform to the more nice visual design to confirm info"): the place's photo, name and estimate on top,
 * then a row per answer with its icon and, while it can still change, a Change button.
 */
import { Icon, type IconName } from '@/core/components/v4'
import { Thumb } from './Thumb'

export interface SummaryRow {
  icon: IconName; label: string; value: string; onEdit?: () => void
  /** Shown whole, across the card (a deal the team wrote: "Food not included" mustn't be cut off; About you and Your
   *  account in Check and send: the re-test, 29 Nov) */
  full?: boolean
}

export function SummaryCard({ photo, icon = 'bed', eyebrow, title, sub, onEditPlace, rows, children }: {
  photo: string | null
  /** Shown when there's no photo: a bed for a stay, a sprout for an apprentice application */
  icon?: IconName
  eyebrow: string
  title: string
  sub?: string | null
  onEditPlace?: () => void
  rows: SummaryRow[]
  children?: React.ReactNode
}) {
  return (
    <div className="sb-sum">
      <div className="sb-sum__place">
        {photo ? <Thumb src={photo} sizes="(min-width: 1024px) 160px, 88px" /> : <span className="sb-sum__ph"><Icon name={icon} size={28} /></span>}
        <span className="sb-sum__txt">
          <small>{eyebrow}</small>
          <b>{title}</b>
          {sub && <em>{sub}</em>}
        </span>
        {onEditPlace ? <button type="button" className="sb-sum__edit" onClick={onEditPlace} aria-label="Change the place">Change</button> : <span />}
      </div>
      <div className="sb-sum__rows">
        {rows.map(r => (
          <div key={r.label} className={r.full ? 'sb-line sb-line--full' : 'sb-line'}>
            <span className="sb-line__icon"><Icon name={r.icon} size={16} /></span>
            <span className="sb-line__txt"><small>{r.label}</small><b>{r.value}</b></span>
            {r.onEdit ? <button type="button" onClick={r.onEdit} aria-label={`Change ${r.label.toLowerCase()}`}>Change</button> : <span />}
          </div>
        ))}
      </div>
      {children}
    </div>
  )
}
