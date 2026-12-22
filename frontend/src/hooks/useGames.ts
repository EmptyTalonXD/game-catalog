import { useEffect, useState } from 'react'
import type { Game } from '../types/game'
import type { GameFilters } from '../services/games'
import { getGames } from '../services/games'

type GamesLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: Game[] }

type GamesResult = {
  requestKey: string
  load: Exclude<GamesLoad, { status: 'loading' }>
}

export function useGames(userId: string | null, filters: GameFilters) {
  const [result, setResult] = useState<GamesResult | null>(null)
  const [attempt, setAttempt] = useState(0)
  const requestKey = JSON.stringify([
    userId, filters.status, filters.platformId, attempt,
  ])

  // Результат относится к конкретным условиям. При их смене показываю
  // ожидание, чтобы старый список не выглядел ответом на новый запрос.
  const load: GamesLoad = result && result.requestKey === requestKey
    ? result.load
    : { status: 'loading' }

  useEffect(() => {
    if (!userId) return

    const controller = new AbortController()
    let active = true
    const appliedFilters: GameFilters = {
      status: filters.status,
      platformId: filters.platformId,
    }

    getGames(appliedFilters, controller.signal)
      .then((data) => {
        if (active) {
          setResult({ requestKey, load: { status: 'success', data } })
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        const message = error instanceof Error
          ? error.message
          : 'Не удалось загрузить игры.'
        setResult({ requestKey, load: { status: 'error', message } })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [userId, filters.status, filters.platformId, requestKey])

  function retry() {
    setAttempt((current) => current + 1)
  }

  return { load, retry }
}
