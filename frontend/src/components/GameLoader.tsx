import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Game } from '../types/game'
import { getGame } from '../services/games'

type GameResult = {
  requestKey: string
} & (
  | { status: 'success'; data: Game | null }
  | { status: 'error'; message: string }
)

type GameLoaderProps = {
  id: string
  children: (game: Game) => ReactNode
}

export function GameLoader({ id, children }: GameLoaderProps) {
  const [result, setResult] = useState<GameResult | null>(null)
  const [attempt, setAttempt] = useState(0)
  const requestKey = JSON.stringify([id, attempt])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getGame(id, controller.signal)
      .then((data) => {
        if (active) setResult({ requestKey, status: 'success', data })
      })
      .catch((error: unknown) => {
        if (!active) return
        const message = error instanceof Error
          ? error.message
          : 'Не удалось загрузить игру.'
        setResult({ requestKey, status: 'error', message })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [id, requestKey])

  if (!result || result.requestKey !== requestKey) {
    return <p role="status">Загружаем игру…</p>
  }

  if (result.status === 'error') {
    return (
      <section>
        <h1>Не удалось загрузить игру</h1>
        <p role="alert">{result.message}</p>
        <button type="button" onClick={() => setAttempt((current) => current + 1)}>
          Повторить
        </button>
      </section>
    )
  }

  if (!result.data) {
    return (
      <section>
        <h1>Игра не найдена</h1>
        <p>Игра отсутствует или недоступна этому аккаунту.</p>
        <Link to="/games">К списку игр</Link>
      </section>
    )
  }

  return children(result.data)
}
