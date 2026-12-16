import { Navigate, Outlet } from 'react-router'
import type { AuthState } from '../hooks/useAuth'

type RequireAuthProps = {
  auth: AuthState
}

export function RequireAuth({ auth }: RequireAuthProps) {
  if (auth.status === 'checking') {
    return <p role="status">Проверяем сессию…</p>
  }

  if (auth.status === 'error') {
    return (
      <section>
        <h1>Не удалось проверить сессию</h1>
        <p role="alert">{auth.message}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Повторить проверку
        </button>
      </section>
    )
  }

  if (auth.status === 'guest') {
    return <Navigate to="/auth" replace />
  }

  return <Outlet />
}
