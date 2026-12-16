import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router'
import type { AuthState } from '../hooks/useAuth'
import { getSupabase } from '../lib/supabase'

type AuthPageProps = {
  auth: AuthState
}

export function AuthPage({ auth }: AuthPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (pending) return

    setError('')
    setMessage('')

    if (mode === 'signup' && password.length < 6) {
      setError('Пароль должен содержать минимум 6 символов.')
      return
    }

    setPending(true)

    try {
      const supabase = getSupabase()

      if (mode === 'signup') {
        const { data, error: signUpError } =
          await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: window.location.origin,
            },
          })

        if (signUpError) throw signUpError

        setPassword('')

        if (!data.session) {
          setMessage(
            'Проверьте почту и подтвердите регистрацию. ' +
            'Затем выполните вход, если потребуется.'
          )
        }
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          })

        if (signInError) throw signInError

        setPassword('')
      }
    } catch (error: unknown) {
      setError(
        error instanceof Error
          ? error.message
          : 'Не удалось выполнить запрос.'
      )
    } finally {
      setPending(false)
    }
  }

  function switchMode() {
    setMode((current) =>
      current === 'signin' ? 'signup' : 'signin'
    )
    setPassword('')
    setError('')
    setMessage('')
  }

  if (auth.status === 'checking') {
    return <p role="status">Проверяем сессию…</p>
  }

  if (auth.status === 'error') {
    return (
      <section>
        <h1>Не удалось проверить сессию</h1>
        <p role="alert">{auth.message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
        >
          Повторить проверку
        </button>
      </section>
    )
  }

  if (auth.status === 'authenticated') {
    return <Navigate to="/games" replace />
  }

  return (
    <section>
      <h1>{mode === 'signin' ? 'Вход' : 'Регистрация'}</h1>

      <form className="game-form" onSubmit={handleSubmit}>
        <p>
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            required
            disabled={pending}
            onChange={(event) => setEmail(event.target.value)}
          />
        </p>

        <p>
          <label htmlFor="auth-password">Пароль</label>
          <input
            id="auth-password"
            type="password"
            autoComplete={
              mode === 'signin'
                ? 'current-password'
                : 'new-password'
            }
            value={password}
            required
            disabled={pending}
            onChange={(event) => setPassword(event.target.value)}
          />
        </p>

        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        <button type="submit" disabled={pending}>
          {pending
            ? 'Подождите…'
            : mode === 'signin'
              ? 'Войти'
              : 'Зарегистрироваться'}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={switchMode}
        >
          {mode === 'signin'
            ? 'Перейти к регистрации'
            : 'Перейти ко входу'}
        </button>
      </form>
    </section>
  )
}