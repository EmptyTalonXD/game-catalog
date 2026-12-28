import { gameStatuses } from './summary.js'
import type { SummaryGame } from './summary.js'

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
    this.name = 'HttpError'
  }
}
// Ошибка с HTTP-кодом и безопасным сообщением. Общий обработчик app.ts превратит её в JSON.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
// Проверяю, что получен объект, а не null, массив или примитивное значение.

function isGameStatus(value: unknown): value is SummaryGame['status'] {
  return gameStatuses.some((status) => status === value)
}
// Проверяю значение во время выполнения; одного объявления типа TypeScript для JSON недостаточно.

function invalid(message: string): never {
  throw new HttpError(400, 'VALIDATION_ERROR', message)
}

function text(value: unknown, field: string, minimum = 0, maximum = 10000): string {
  if (typeof value !== 'string') invalid(`Поле ${field}: ожидается строка.`)
  const result = value.trim()
  const length = Array.from(result).length
  if (length < minimum || length > maximum) invalid(`Поле ${field}: длина от ${minimum} до ${maximum} символов.`)
  return result
}

function numberOrNull(value: unknown, field: string, minimum: number, maximum: number): number | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    invalid(`Поле ${field}: число от ${minimum} до ${maximum} либо null.`)
  }
  return value
}

export function parseCreateGame(value: unknown) {
  if (!isRecord(value)) invalid('Ожидается JSON-объект игры.')
  const allowed = ['title', 'description', 'platform', 'genre', 'status', 'rating', 'achievementProgress', 'note']
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    invalid('Разрешены только поля игры. id, owner_id и created_at передавать нельзя.')
  }
  if (!isGameStatus(value.status)) invalid('Недопустимый статус игры.')
  return {
    title: text(value.title, 'title', 3, 100),
    description: text(value.description, 'description'),
    platform: text(value.platform, 'platform', 1, 100),
    genre: text(value.genre, 'genre', 1),
    status: value.status,
    rating: numberOrNull(value.rating, 'rating', 1, 10),
    achievementProgress: numberOrNull(value.achievementProgress, 'achievementProgress', 0, 100),
    note: text(value.note, 'note'),
  }
}
// Нормализую только редактируемые поля; владелец и служебные значения не принимаются из браузера.
// Размер текста ограничиваю для входа API; инварианты предметной области также защищены CHECK/FK/RLS БД.
export type GameInput = ReturnType<typeof parseCreateGame>
export type SummaryFilters = { status?: SummaryGame['status']; platformId?: string }

export function parseSummaryFilters(value: unknown): SummaryFilters {
  if (!isRecord(value)) invalid('Некорректные параметры сводки.')
  if (Object.keys(value).some((key) => !['status', 'platformId'].includes(key))) {
    invalid('Для сводки разрешены status и platformId. Владелец определяется по сессии.')
  }
  let status: SummaryGame['status'] | undefined
  if (value.status !== undefined && value.status !== 'all') {
    if (!isGameStatus(value.status)) invalid('Недопустимый статус игры.')
    status = value.status
  }
  return {
    status,
    platformId: value.platformId === undefined || value.platformId === 'all'
      ? undefined : text(value.platformId, 'platformId', 1, 100),
  }
}
// В каталоге использую статус и платформу вместо календарного периода; повторные query-параметры отклоняются.
