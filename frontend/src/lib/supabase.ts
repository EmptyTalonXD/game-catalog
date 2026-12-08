import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (client !== null) {
    return client
  }

  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const publishableKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (!url || !publishableKey) {
    throw new Error(
      'Не настроены переменные Supabase в frontend/.env.local'
    )
  }

  client = createClient(url, publishableKey)

  return client
}