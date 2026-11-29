import { notFound } from 'next/navigation'
import { LostLink } from '@/modules/m20-stays/book/LostLink'
import { STAYS_ON } from '@/modules/m20-stays/lib/config'

export const metadata = { title: 'Your private link', robots: { index: false, follow: false } }

/** Lost your link? A new one by email */
export default function LostLinkPage() {
  if (!STAYS_ON) notFound()
  return <LostLink />
}
