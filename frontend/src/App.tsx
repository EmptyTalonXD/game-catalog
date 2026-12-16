import { useState } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { useAuth } from './hooks/useAuth'
import { useGames } from './hooks/useGames'
import type { AuthState } from './hooks/useAuth'
import { getSupabase } from './lib/supabase'
import { AppLayout } from './app/AppLayout'
import { RequireAuth } from './app/RequireAuth'
import { AuthPage } from './pages/AuthPage'
import { GamesPage } from './pages/GamesPage'
import { GameDetailsPage } from './pages/GameDetailsPage'
import { NewGamePage } from './pages/NewGamePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { EditGamePage } from './pages/EditGamePage'
import './App.css'

export default function App() {
  const auth = useAuth()
  const [signOutPending, setSignOutPending] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  const authKey = auth.status === 'authenticated'
    ? auth.session.user.id
    : 'guest'

  async function handleSignOut(): Promise<void> {
    if (signOutPending) return

    setSignOutPending(true)
    setSignOutError('')

    try {
      const { error } = await getSupabase().auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch (error: unknown) {
      setSignOutError(
        error instanceof Error ? error.message : 'Не удалось выйти из аккаунта.'
      )
    } finally {
      setSignOutPending(false)
    }
  }

  return (
    <AppRoutes
      key={authKey}
      auth={auth}
      onSignOut={handleSignOut}
      signOutPending={signOutPending}
      signOutError={signOutError}
    />
  )
}

type AppRoutesProps = {
  auth: AuthState
  onSignOut: () => Promise<void>
  signOutPending: boolean
  signOutError: string
}

function AppRoutes(props: AppRoutesProps) {
  // AppRoutes пересоздаётся по ключу аккаунта: личные данные не переходят между сессиями.
  const userId = props.auth.status === 'authenticated'
    ? props.auth.session.user.id
    : null
  const {
    load, refreshing, refreshError, retry,
    createGame, updateGame, deleteGame,
  } = useGames(userId)
  const games = load.status === 'success' ? load.data : []

  const gamesContent = load.status === 'loading'
    ? <p role="status">Загружаем игры…</p>
    : load.status === 'error'
      ? (
        <section>
          <h1>Не удалось загрузить игры</h1>
          <p role="alert">{load.message}</p>
          <button type="button" disabled={refreshing} onClick={retry}>
            Повторить
          </button>
        </section>
      )
      : (
        <>
          {refreshError && (
            <div role="alert">
              <p>{refreshError}</p>
              <p>Показаны последние полученные данные. Повторите загрузку списка.</p>
              <button type="button" disabled={refreshing} onClick={retry}>
                Обновить список
              </button>
            </div>
          )}
          {refreshing && <p role="status">Обновляем список игр…</p>}
          <Outlet />
        </>
      )
  return (
    <Routes>
      <Route element={<AppLayout {...props} />}>
        <Route index element={<Navigate to="/games" replace />} />
        <Route path="auth" element={<AuthPage auth={props.auth} />} />

        <Route element={<RequireAuth auth={props.auth} />}>
          <Route element={gamesContent}>
            <Route path="games" element={<GamesPage games={games} />} />
            <Route
              path="games/new"
              element={<NewGamePage onCreate={createGame} />}
            />
            <Route
              path="games/:id"
              element={
                <GameDetailsPage games={games} onDelete={deleteGame} />
              }
            />
            <Route
              path="games/:id/edit"
              element={
                <EditGamePage games={games} onUpdate={updateGame} />
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
