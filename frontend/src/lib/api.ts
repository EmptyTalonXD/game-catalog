export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export async function apiFetch(
  path: string,
  accessToken: string,
  init: RequestInit = {},
  apiBaseUrl: string | undefined = import.meta.env.VITE_API_BASE_URL,
): Promise<unknown> {
  if (!accessToken) throw new ApiError(401, 'UNAUTHORIZED', 'Требуется вход в аккаунт.')
  let url: URL
  try {
    const base = new URL(apiBaseUrl?.trim() ?? '')
    if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password ||
      base.pathname !== '/' || base.search || base.hash || !path.startsWith('/api/') || path.includes('\\')) {
      throw new Error('Некорректный URL')
    }
    url = new URL(path, base)
  } catch {
    throw new Error('Настройте VITE_API_BASE_URL: origin API без пути, например http://localhost:3000.')
  }

  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${accessToken}`)
  if (init.body !== undefined && init.body !== null) headers.set('Content-Type', 'application/json')
  const requestSignal = init.signal
    ? AbortSignal.any([init.signal, AbortSignal.timeout(90000)])
    : AbortSignal.timeout(90000)
  let response: Response
  try {
    response = await fetch(url, { ...init, headers, credentials: 'omit', signal: requestSignal })
  } catch (error: unknown) {
    if (init.signal?.aborted) throw error
    if (requestSignal.aborted) throw new Error('API не ответил за 90 секунд. Повторите запрос.', { cause: error })
    throw new Error('API недоступен. Проверьте запуск backend или соединение и повторите запрос.', { cause: error })
  }
  const payload: unknown = await response.json().catch(() => null)
  if (init.signal?.aborted) throw new DOMException('Запрос отменён', 'AbortError')
  if (requestSignal.aborted) throw new Error('API не ответил за 90 секунд. Повторите запрос.')
  const envelope = payload && typeof payload === 'object' ? payload as Record<string, unknown> : null
  if (!response.ok) {
    const error = envelope?.error && typeof envelope.error === 'object'
      ? envelope.error as Record<string, unknown> : null
    throw new ApiError(response.status, typeof error?.code === 'string' ? error.code : 'HTTP_ERROR',
      response.status === 401
        ? 'Сессия недействительна или истекла. Выйдите из аккаунта и войдите снова.'
        : typeof error?.message === 'string' ? error.message : `HTTP ${response.status}`)
  }
  if (!envelope || !Object.hasOwn(envelope, 'data')) throw new Error('API вернул некорректный ответ.')
  return envelope.data
}
// Общий HTTP-клиент: токен передаётся аргументом из актуальной Session, отдельно его не кэширую.
// Не пишу JWT в URL, журнал или cookies. Полученные данные остаются unknown до предметной проверки.
// 90 секунд учитывают первый запуск бесплатного Render; уход со страницы отменяет ожидание раньше.
