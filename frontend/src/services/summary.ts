import type { GameFilters } from './games'
import { apiFetch } from '../lib/api'

export type GameSummary = {
  total: number
  completed: number
  averageRating: number | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseGameSummary(value: unknown): GameSummary {
  if (!isRecord(value) || !isRecord(value.data)) {
    throw new Error('API вернул некорректный ответ сводки.')
  }
  const { total, completed, averageRating } = value.data
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 ||
    typeof completed !== 'number' || !Number.isSafeInteger(completed) || completed < 0 || completed > total ||
    (averageRating !== null && (typeof averageRating !== 'number' || !Number.isFinite(averageRating) ||
      averageRating < 1 || averageRating > 10)) ||
    (total === 0 && averageRating !== null)) {
    throw new Error('API вернул некорректные показатели сводки.')
  }
  return { total, completed, averageRating }
}
// Верхнего предела 500 больше нет: Node дочитывает все страницы разрешённых данных.

export async function getGameSummary(
  filters: GameFilters,
  accessToken: string,
  signal?: AbortSignal,
  apiBaseUrl?: string,
): Promise<GameSummary> {
  const query = new URLSearchParams()
  if (filters.status !== 'all') query.set('status', filters.status)
  if (filters.platformId !== 'all') query.set('platformId', filters.platformId)
  const path = '/api/summary' + (query.size ? '?' + query.toString() : '')
  const data = await apiFetch(path, accessToken, { method: 'GET', signal }, apiBaseUrl)
  return parseGameSummary({ data })
}
// Передаю условия и текущий токен. Массив игр и готовые показатели из браузера не отправляются.
