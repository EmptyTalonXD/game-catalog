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

export function parseSummaryBody(value: unknown): SummaryGame[] {
  if (!isRecord(value)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Ожидается JSON-объект с полем items.')
  }

  if (Object.keys(value).some((key) => key !== 'items')) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'В теле разрешено только поле items.')
  }
  // Контракт принимает исходные элементы, а не готовые счётчики или данные аккаунта.

  const items = value.items
  if (!Array.isArray(items) || items.length > 500) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'items должен быть массивом до 500 элементов.')
  }
  // Пустой массив допустим. Размер ограничиваю отдельно от лимита JSON-тела в Express.

  return items.map((item: unknown, index) => {
    if (!isRecord(item) || Object.keys(item).some((key) => key !== 'status' && key !== 'rating')) {
      throw new HttpError(400, 'VALIDATION_ERROR', `Элемент ${index + 1}: ожидаются только status и rating.`)
    }

    const { status, rating } = item
    if (!isGameStatus(status)) {
      throw new HttpError(400, 'VALIDATION_ERROR', `Элемент ${index + 1}: недопустимый статус игры.`)
    }

    if (
      rating !== null &&
      (typeof rating !== 'number' || !Number.isFinite(rating) || rating < 1 || rating > 10)
    ) {
      throw new HttpError(400, 'VALIDATION_ERROR', `Элемент ${index + 1}: оценка должна быть числом от 1 до 10 либо null.`)
    }
    // Статус ограничен списком, оценка — диапазоном. Оба поля обязательны, rating может быть null.

    return { status, rating }
    // Создаю новый объект только из проверенных значений; приведение as SummaryGame[] не использую.
  })
}
