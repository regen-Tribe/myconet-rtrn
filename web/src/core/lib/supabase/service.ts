import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/core/types/supabase'

/**
 * Server-only client with the service-role key: bypasses RLS. Only for routes with no signed-in
 * person (webhooks) or writes the person may not make themselves; check access before using it.
 */
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Supabase service client not configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)')
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Never memoized: in a server component Next.js answers a second identical GET in the same render from the first
    // one, so a read after this client's own write saw the row as it was before (the stay page's first opening said
    // "Choose a password" after the account was made: QA, 29 Nov). A signal of its own opts a fetch out of that
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: init?.signal ?? new AbortController().signal }) },
  })
}
