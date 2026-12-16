import { NavLink, Outlet } from 'react-router'
import type { AuthState } from '../hooks/useAuth'

type AppLayoutProps = {
  auth: AuthState
  onSignOut: () => Promise<void>
  signOutPending: boolean
  signOutError: string
}

export function AppLayout({
  auth,
  onSignOut,
  signOutPending,
  signOutError,
}: AppLayoutProps) {
  return (
    <div className="app">
      <header>
        <p className="app-title">Каталог игр</p>
        <p>Личная коллекция игр, оценки и статусы прохождения.</p>

        {auth.status === 'authenticated' && (
          <>
            <p>Вы вошли как: {auth.session.user.email}</p>

            <p className="storage-notice">
              Игры сохраняются в вашем аккаунте.
            </p>

            <nav aria-label="Основная навигация">
              <NavLink to="/games" end>
                Мои игры
              </NavLink>

              <NavLink to="/games/new">
                Добавить игру
              </NavLink>

              <button
                type="button"
                disabled={signOutPending}
                onClick={onSignOut}
              >
                {signOutPending ? 'Выходим…' : 'Выйти'}
              </button>
            </nav>
          </>
        )}

        {auth.status === 'guest' && (
          <nav aria-label="Основная навигация">
            <NavLink to="/auth">Вход и регистрация</NavLink>
          </nav>
        )}

        {signOutError && (
          <p className="form-error" role="alert">{signOutError}</p>
        )}
      </header>

      <main>
        <Outlet />
      </main>
    </div>
  )
}
