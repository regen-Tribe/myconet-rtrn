import { STATUS_LABEL, type Status } from '../lib/stages'
import { stc } from './status-ui'
import '../contacts.css'
import '../status.css'

/** A status pill in its one colour (status-ui.ts, status.css), and the "Missing items" flag before arrival */
export function StatusPill({ status, missing }: { status: Status | null; missing?: string[] }) {
  return (
    <>
      <span className={status ? `ct-st ${stc(status)}` : 'ct-st ct-st--none'}>{status ? STATUS_LABEL[status] : 'No stay'}</span>
      {!!missing?.length && <span className="ct-st ct-st--miss" title={`Missing before arrival: ${missing.join(', ')}`}>Missing items</span>}
    </>
  )
}
