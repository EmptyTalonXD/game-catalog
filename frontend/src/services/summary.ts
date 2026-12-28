import type { Game } from '../types/game'

export type GameSummary = {
  total: number
  completed: number
  averageRating: number | null
}
// Описываю результат API. Формат соответствует backend, но frontend не импортирует серверный код.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseGameSummary(value: unknown): GameSummary {
  if (!isRecord(value) || !isRecord(value.data)) {
    throw new Error('API вернул некорректный ответ сводки.')
  }

  const { total, completed, averageRating } = value.data
  if (
    typeof total !== 'number' || !Number.isInteger(total) || total < 0 || total > 500 ||
    typeof completed !== 'number' || !Number.isInteger(completed) || completed < 0 || completed > total ||
    (averageRating !== null && (
      typeof averageRating !== 'number' || !Number.isFinite(averageRating) ||
      averageRating < 1 || averageRating > 10
    )) ||
    (total === 0 && averageRating !== null)
  ) {
    throw new Error('API вернул некорректные показатели сводки.')
  }
  // Проверяю ответ во время выполнения: одной записи as GameSummary для этого недостаточно.

  return { total, completed, averageRating }
}

function getSummaryUrl(apiBaseUrl: string | undefined): string {
  if (!apiBaseUrl?.trim()) {
    throw new Error('Не настроен VITE_API_BASE_URL в frontend/.env.local. После настройки перезапустите Vite.')
  }

  try {
    const base = new URL(apiBaseUrl.trim())
    if (
      (base.protocol !== 'http:' && base.protocol !== 'https:') ||
      base.username || base.password || base.search || base.hash || base.pathname !== '/'
    ) {
      throw new Error('Некорректный базовый адрес')
    }
    return new URL('/api/summary/games', base).href
  } catch {
    throw new Error('VITE_API_BASE_URL должен содержать адрес API, например http://localhost:3000, без пути и параметров.')
  }
}
// Адрес сервера читаю из окружения, а не зашиваю в запрос. Проверяю понятную ошибку настройки.

export async function getGameSummary(
  games: readonly Game[],
  signal?: AbortSignal,
  apiBaseUrl: string | undefined = import.meta.env.VITE_API_BASE_URL
): Promise<GameSummary> {
  const url = getSummaryUrl(apiBaseUrl)
  // Третий параметр по умолчанию берётся из Vite env; в тестах передаю отдельный адрес явно.

  if (games.length > 500) {
    throw new Error('Для сводки допустимо до 500 игр. Сузьте список фильтрами и повторите расчёт.')
  }

  const requestSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
    : AbortSignal.timeout(10000)
  // Запрос отменяется при уходе со страницы или после 10 секунд ожидания.

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({
        items: games.map(({ status, rating }) => ({ status, rating })),
      }),
      signal: requestSignal,
    })
    // Передаю только нужные расчёту поля. Названия, owner_id, email, токены и cookies не отправляю.
  } catch (error: unknown) {
    if (signal?.aborted) throw error
    if (requestSignal.aborted) {
      throw new Error('API сводки не ответил за 10 секунд. Повторите расчёт.', { cause: error })
    }
    throw new Error('API сводки недоступен. Проверьте запуск backend и соединение. Работа с играми через Supabase доступна отдельно.', { cause: error })
  }

  const payload: unknown = await response.json().catch(() => null)
  if (signal?.aborted) throw new DOMException('Запрос отменён', 'AbortError')
  // Невалидный JSON не выдаю за готовую сводку; отменённый результат не показываю.

  if (!response.ok) {
    const message = isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === 'string'
      ? payload.error.message
      : `HTTP ${response.status}`
    throw new Error(`Не удалось рассчитать сводку: ${message}`)
  }

  const result = parseGameSummary(payload)
  if (result.total !== games.length) {
    throw new Error('API вернул сводку для другого количества игр. Повторите расчёт.')
  }
  return result
  // Показатели вычисляет backend; здесь проверяю форму ответа и соответствие размеру отправленного набора.
}
