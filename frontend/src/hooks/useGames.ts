import { useCallback, useEffect, useRef, useState } from 'react'
import type { Game, GameDraft } from '../types/game'
import {
  getGames,
  createGame as createGameInDb,
  updateGame as updateGameInDb,
  deleteGame as deleteGameInDb,
} from '../services/games'

type GamesLoad =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: Game[] }

export function useGames(userId: string | null) {
  const [load, setLoad] = useState<GamesLoad>({ status: 'loading' })
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const mounted = useRef(false)
  const readVersion = useRef(0)
  const readController = useRef<AbortController | null>(null)

  const reload = useCallback((): Promise<void> => {
    if (!userId || !mounted.current) return Promise.resolve()

    const version = ++readVersion.current
    readController.current?.abort()
    const controller = new AbortController()
    readController.current = controller

    return getGames(controller.signal).then((games) => {
      if (!mounted.current || version !== readVersion.current) return

      setLoad({ status: 'success', data: games })
      setRefreshError('')
    }).catch((error: unknown) => {
      if (!mounted.current || version !== readVersion.current) return

      const message = error instanceof Error
        ? error.message
        : 'Не удалось загрузить игры.'

      setRefreshError(message)
      setLoad((current) => current.status === 'success'
        ? current
        : { status: 'error', message })
      throw error
    }).finally(() => {
      if (mounted.current && version === readVersion.current) {
        setRefreshing(false)
      }
    })
  }, [userId])

  useEffect(() => {
    mounted.current = true
    void reload().catch(() => undefined)

    return () => {
      mounted.current = false
      readVersion.current += 1
      readController.current?.abort()
    }
  }, [reload])

  function retry() {
    setRefreshing(true)
    setLoad((current) => current.status === 'success'
      ? current
      : { status: 'loading' })
    setRefreshError('')
    void reload().catch(() => undefined)
  }

  async function refreshAfterWrite() {
    // Запись уже подтверждена БД. Ошибка последующего чтения отображается
    // отдельно и не превращает успешное создание в повторную отправку INSERT.
    setRefreshing(true)
    await reload().catch(() => undefined)
  }

  async function createGame(draft: GameDraft): Promise<string> {
    if (!userId) throw new Error('Войдите в аккаунт.')

    const created = await createGameInDb(draft)
    if (!mounted.current) return created.id

    setLoad((current) => current.status === 'success'
      ? { status: 'success', data: [created, ...current.data] }
      : current)
    await refreshAfterWrite()
    return created.id
  }

  async function updateGame(id: string, draft: GameDraft): Promise<void> {
    if (!userId) throw new Error('Войдите в аккаунт.')

    const updated = await updateGameInDb(id, draft)
    if (!mounted.current) return

    setLoad((current) => current.status === 'success'
      ? {
        status: 'success',
        data: current.data.map((game) => game.id === id ? updated : game),
      }
      : current)
    await refreshAfterWrite()
  }

  async function deleteGame(id: string): Promise<void> {
    if (!userId) throw new Error('Войдите в аккаунт.')

    await deleteGameInDb(id)
    if (!mounted.current) return

    setLoad((current) => current.status === 'success'
      ? {
        status: 'success',
        data: current.data.filter((game) => game.id !== id),
      }
      : current)
    await refreshAfterWrite()
  }

  return {
    load,
    refreshing,
    refreshError,
    retry,
    createGame,
    updateGame,
    deleteGame,
  }
}
