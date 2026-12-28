export const gameStatuses = ['planned', 'playing', 'completed', 'paused', 'dropped'] as const
// Перечисляю допустимые статусы. as const сохраняет конкретные строковые значения в типе.

export type SummaryGame = {
  status: (typeof gameStatuses)[number]
  rating: number | null
}
// Для расчёта нужны только статус и оценка. Полная запись игры здесь не требуется.
// [number] получает тип любого элемента массива gameStatuses.

export type GameSummary = {
  total: number
  completed: number
  averageRating: number | null
}
// Результат: всего игр, сколько пройдено и средняя оценка либо null при отсутствии оценок.

export function calculateGameSummary(items: readonly SummaryGame[]): GameSummary {
  let completed = 0
  let ratingsTotal = 0
  let ratedCount = 0
  // Начинаю с нулевых счётчиков. readonly показывает, что функция не меняет входной массив.

  for (const item of items) {
    if (item.status === 'completed') completed += 1
    // Пройденной считаю только игру со статусом completed.

    if (item.rating !== null) {
      ratingsTotal += item.rating
      ratedCount += 1
    }
    // Неуказанную оценку не считаю нулём и не включаю в количество оценённых игр.
  }

  return {
    total: items.length,
    completed,
    averageRating: ratedCount === 0
      ? null
      : Math.round((ratingsTotal / ratedCount) * 100) / 100,
  }
  // Среднее округляю до двух знаков. При пустом наборе: 0, 0 и null.
  // Это чистая функция: результат зависит только от items; HTTP, база и текущая дата ей не нужны.
}
