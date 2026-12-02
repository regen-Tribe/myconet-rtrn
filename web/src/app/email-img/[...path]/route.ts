/** The emails' logo and place photos from the portal's own address (`m20-stays/lib/email-images.ts`) */
import { serveEmailImage } from '@/modules/m20-stays/lib/email-images'

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return serveEmailImage((await params).path)
}
