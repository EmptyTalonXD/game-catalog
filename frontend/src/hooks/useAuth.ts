import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getSupabase } from '../lib/supabase'

export type AuthState =
  | { status: 'checking' }
  | { status: 'guest' }
  | { status: 'authenticated'; session: Session }
  | { status: 'error'; message: string }

function fromSession(session: Session | null): AuthState {
  return session
    ? { status: 'authenticated', session }
    : { status: 'guest' }
}

export function useAuth(): AuthState {
  const [auth, setAuth] = useState<AuthState>({
    status: 'checking',
  })

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined

    async function restoreSession() {
      const supabase = getSupabase()

      const { data: { subscription } } = supabase.auth
        .onAuthStateChange((_event, session) => {
          if (active) {
            setAuth(fromSession(session))
          }
        })

      unsubscribe = () => subscription.unsubscribe()

      const { data, error } = await supabase.auth.getSession()

      if (!active) return
      if (error) throw error

      setAuth((current) =>
        current.status === 'checking'
          ? fromSession(data.session)
          : current
      )
    }

    void restoreSession().catch((error: unknown) => {
      if (!active) return

      const message = error instanceof Error
        ? error.message
        : 'Не удалось проверить сессию.'

      setAuth((current) =>
        current.status === 'checking'
          ? { status: 'error', message }
          : current
      )
    })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  return auth
}