import { EmptyState } from '@/core/components/v4'

/** Every lock says how to unlock it (decision #79): Stays are for admins and the hospitality circle's leads */
export function StaysLocked() {
  return (
    <div className="v4-page">
      <EmptyState icon="lock" title="People and Bookings are for admins and the hospitality lead"
        text="Guests' stays and contact details are private. Ask an admin if you need to see them." />
    </div>
  )
}
