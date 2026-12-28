import { createClient } from '@supabase/supabase-js'
import type { ApiConfig } from './config.js'

export function createSupabaseAccess(config: ApiConfig, fetchImplementation: typeof fetch = fetch) {
  const authOptions = {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  }
  const options = { auth: authOptions, global: { fetch: fetchImplementation } }
  const verifier = createClient(config.supabaseUrl, config.publishableKey, options)

  return {
    verifyUser: (token: string) => verifier.auth.getUser(token),
    createUserClient(token: string) {
      return createClient(config.supabaseUrl, config.publishableKey, {
        ...options,
        accessToken: async () => token,
      })
    },
  }
}
// getUser(token) подтверждает личность через Supabase Auth. verifier не сохраняет пользовательскую сессию.
// Для данных каждый раз создаю новый клиент: accessToken замыкает JWT только конкретного запроса.
// publishable key вместе с JWT сохраняют действие RLS; secret/service_role здесь не используются.
// Третий аргумент нужен тестам для подмены сети; рабочее приложение использует обычный fetch.
export type SupabaseAccess = ReturnType<typeof createSupabaseAccess>
