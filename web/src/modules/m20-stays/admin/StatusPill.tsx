import { STATUS_LABEL, type Status } from '../lib/stages'
import { stc } from './status-ui'
import '../contacts.css'
import '../status.css'

/** The statuses whose word alone doesn't say it (the review of 9 Dec: "Arrived?" had no explanation) */
const STATUS_HINT: Partial<Record<Status, string>> = {
  arrived_unconfirmed: 'Moved On site on their arrival day. An admin confirms they are really here.',
  booked_before: 'Booked before the portal: the money is in the team’s sheet.',
  lead: 'Added by the team from a message: no request sent yet.',
}

/** A status pill in its one colour (status-ui.ts, status.css), and the "Missing items" flag before arrival */
export function StatusPill({ status, missing }: { status: Status | null; missing?: string[] }) {
  return (
    <>
      <span className={status ? `ct-st ${stc(status)}` : 'ct-st ct-st--none'} title={status ? STATUS_HINT[status] : undefined}>{status ? STATUS_LABEL[status] : 'No stay'}</span>
      {!!missing?.length && <span className="ct-st ct-st--miss" title={`Missing before arrival: ${missing.join(', ')}`}>Missing items</span>}
    </>
  )
}
