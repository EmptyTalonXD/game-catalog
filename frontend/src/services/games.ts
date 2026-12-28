import type { Game, GameDraft } from '../types/game'
// Подключаю описания данных: Game — игра для интерфейса, GameDraft — черновик формы.
// import type нужен для проверки TypeScript; сам по себе данные не загружает.

import { getSupabase } from '../lib/supabase'
import { apiFetch } from '../lib/api'
// Подключаю свою функцию, которая возвращает настроенный клиент Supabase.
// getGames и другие функции ниже — мои; select, insert, update, delete — методы клиента.

export type GameFilters = {
  status: 'all' | Game['status']
  // Статус может быть 'all' либо одним из допустимых статусов игры.
  // Game['status'] берёт тип поля status из Game; знак | означает выбор варианта.

  platformId: string
  // Здесь храню код платформы, например 'pc' или 'switch'; 'all' означает все платформы.
}
// Описываю единый объект двух фильтров. export позволяет использовать тип в других файлах.

export const emptyGameFilters: GameFilters = {
  status: 'all',
  platformId: 'all',
}
// Исходные условия: отбор по статусу и платформе отключён.
// Этот объект использую при открытии списка и сбросе фильтров.
// Он не отключает RLS: база продолжает ограничивать доступ своими политиками.

type GameRow = {
  id: string
  owner_id: string
  platform_id: string
  // id — идентификатор игры; owner_id — владельца; platform_id — связанной платформы.
  // Для доступа база сравнивает owner_id с auth.uid(), а не id игры с id пользователя.

  title: string
  description: string
  genre: string
  status: Game['status']
  // Основные поля записи. Допустимые статусы беру из общего типа Game.

  rating: number | null
  achievement_progress: number | null
  // Число либо null: значение может быть не указано. Для достижений 0 — это 0%, а null — «не указано».

  note: string
  created_at: string
  // Заметка и дата создания. Дата приходит строкой в ответе API.

  platforms: { id: string; name: string } | null
  // Вложенный объект платформы, полученный вместе с игрой; допускаю отсутствие объекта.
}
// GameRow описывает ожидаемый ответ базы с её названиями полей.
// Тип TypeScript сам не проверяет полученный JSON во время выполнения.

const gameColumns =
  'id, owner_id, platform_id, title, description, genre, status, ' +
  'rating, achievement_progress, note, created_at, platforms(id, name)'
// Общий набор полей для чтения списка, карточки и результатов сохранения.
// platforms(id, name) запрашивает связанную платформу по существующему FK.
// Игра и название платформы приходят в одном запросе; отдельный запрос за названием не нужен.

function fromRow(row: GameRow): Game {
  // Преобразую одну строку базы GameRow в объект Game, удобный компонентам.
  const platform = row.platforms
  // Сохраняю вложенный объект в короткую локальную переменную.

  if (
    !platform ||
    Array.isArray(platform) ||
    platform.id !== row.platform_id ||
    typeof platform.name !== 'string' ||
    platform.name.trim() === ''
  ) {
    throw new Error('Не удалось загрузить платформу игры. Повторите попытку.')
  }
  // Проверяю связь: объект есть, это не массив, его id совпадает с platform_id,
  // а название является непустой строкой. || означает «или»: достаточно одного нарушения.
  // trim() убирает пробелы по краям. throw прерывает функцию и передаёт ошибку вызывающему коду.

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    platform: row.platform_id,
    platformName: platform.name,
    // Сохраняю код для формы и записи, а название — для показа в карточках.
    genre: row.genre,
    status: row.status,
    rating: row.rating,
    achievementProgress: row.achievement_progress,
    // Преобразую название поля из формата базы в формат интерфейса; значение 0 сохраняется.
    note: row.note,
  }
  // Возвращаю новый объект Game. Компонентам не нужно разбирать вложенный ответ базы.
}

function toWrite(draft: GameDraft) {
  // Выполняю обратное преобразование: из черновика формы готовлю поля для записи в БД.
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    platform_id: draft.platform.trim(),
    genre: draft.genre.trim(),
    status: draft.status,
    rating: draft.rating,
    achievement_progress: draft.achievementProgress,
    note: draft.note.trim(),
  }
  // Явно перечисляю отправляемые поля и убираю пробелы по краям текста.
  // platform превращается в platform_id, achievementProgress — в achievement_progress.
  // id, owner_id и platformName не отправляю: при создании id и владелец берутся из DEFAULT,
  // при изменении они сохраняются; название берётся из справочника. RLS проверяет владельца.
}

export async function getGames(
  filters: GameFilters,
  signal?: AbortSignal
): Promise<Game[]> {
  // Загружаю список. filters — применённые условия; signal? — необязательный сигнал отмены.
  // async позволяет использовать await. Promise<Game[]> означает будущий результат: массив игр.
  let query = getSupabase()
    .from('games')
    .select(gameColumns)
    .order('created_at', { ascending: false })
  // Собираю запрос: таблица games, общий набор полей, новые игры раньше старых.
  // Пока добавляю параметры; ответ запроса ожидаю ниже через await.

  if (filters.status !== 'all') {
    query = query.eq('status', filters.status)
  }
  // При конкретном статусе добавляю равенство: например status = 'planned'.
  // Для 'all' условие пропускаю: это служебное значение интерфейса.

  const platformId = filters.platformId.trim()
  if (platformId && platformId !== 'all') {
    query = query.eq('platform_id', platformId)
  }
  // Добавляю отбор по коду платформы, только если он непустой и отличается от 'all'.
  // Если активны оба фильтра, запись должна соответствовать обоим условиям.
  // Фильтры задают отбор, а права доступа проверяют существующие политики RLS в базе.

  if (signal) {
    query = query.abortSignal(signal)
  }
  // Подключаю сигнал отмены. useGames может отменить загрузку при уходе или смене условий.

  const { data, error } = await query
    .overrideTypes<GameRow[], { merge: false }>()
  // await ожидает ответ. Из результата извлекаю data (записи) и error (ошибку).
  // overrideTypes заменяет ожидаемый TypeScript-тип результата на GameRow[].
  // Это указание типов; реальную проверку связанного объекта выполняет fromRow.

  if (signal?.aborted) {
    throw new DOMException('Запрос отменён', 'AbortError')
  }
  // Отменённый запрос не считаю успешной загрузкой. ?. проверяет сигнал, если он передан.

  if (error) {
    throw new Error(`Не удалось загрузить игры: ${error.message}`)
  }
  // Ошибку API передаю хуку. Ошибка загрузки и успешно полученный пустой список различаются.

  return data.map(fromRow)
  // map применяет fromRow к каждой строке и собирает массив Game для списка на странице.
}

export async function getGame(
  id: string,
  signal?: AbortSignal
): Promise<Game | null> {
  // Загружаю одну игру. Результат — объект Game либо null, если доступная запись не найдена.
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!uuid.test(id)) return null
  // Проверяю формат идентификатора UUID. При неверном формате запрос не отправляю.
  // Эта проверка не проверяет существование игры и не предоставляет доступ к ней.

  let query = getSupabase()
    .from('games')
    .select(gameColumns)
    .eq('id', id)
  // Выбираю конкретную игру по id вместе с платформой.
  // Условий списка здесь нет: карточка работает независимо от фильтров статуса и платформы.

  if (signal) query = query.abortSignal(signal)
  // Разрешаю GameLoader отменить ненужную загрузку, например при уходе со страницы.

  const { data, error } = await query
    .maybeSingle()
    .overrideTypes<GameRow | null, { merge: false }>()
  // maybeSingle ожидает одну строку либо отсутствие строки; больше одной — ошибка.
  // Ожидаемый тип ответа: GameRow или null. await дожидается выполнения запроса.

  if (signal?.aborted) {
    throw new DOMException('Запрос отменён', 'AbortError')
  }
  // Передаю факт отмены вместо успешного результата.

  if (error) {
    throw new Error(`Не удалось загрузить игру: ${error.message}`)
  }
  // Ошибка запроса попадёт в GameLoader, который показывает сообщение и кнопку повтора.

  return data ? fromRow(data) : null
  // Если запись есть — преобразую её; иначе возвращаю null.
  // Отсутствующая игра и строка, скрытая RLS, дают общее сообщение о недоступной игре.
}

export async function createGame(
  draft: GameDraft,
  accessToken: string,
): Promise<Game> {
  // ЛР 9: создаю через свой Node API; чтение, изменение и удаление остаются в Supabase под RLS.
  const row = await apiFetch('/api/games', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      title: draft.title, description: draft.description, platform: draft.platform,
      genre: draft.genre, status: draft.status, rating: draft.rating,
      achievementProgress: draft.achievementProgress, note: draft.note,
    }),
  })
  // Явно перечисляю поля: случайные id/owner_id из объекта не попадут в HTTP-тело.
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new Error('API вернул некорректную игру.')
  }
  const record = row as Record<string, unknown>
  const strings = ['id', 'owner_id', 'platform_id', 'title', 'description', 'genre', 'status', 'note', 'created_at']
  if (strings.some((key) => typeof record[key] !== 'string') ||
    !['planned', 'playing', 'completed', 'paused', 'dropped'].includes(String(record.status)) ||
    (record.rating !== null && (typeof record.rating !== 'number' || !Number.isFinite(record.rating) || record.rating < 1 || record.rating > 10)) ||
    (record.achievement_progress !== null && (typeof record.achievement_progress !== 'number' ||
      !Number.isFinite(record.achievement_progress) || record.achievement_progress < 0 || record.achievement_progress > 100))) {
    throw new Error('API вернул некорректные поля игры.')
  }
  return fromRow(row as GameRow)
  // fromRow проверяет связанную платформу и сохраняет 0% отдельно от null.
}

export async function updateGame(
  id: string,
  draft: GameDraft
): Promise<Game> {
  // Изменяю игру с переданным id, используя значения черновика.
  const { data, error } = await getSupabase()
    .from('games')
    .update(toWrite(draft))
    .eq('id', id)
    .select(gameColumns)
    .maybeSingle()
    .overrideTypes<GameRow | null, { merge: false }>()
  // update задаёт новые поля; eq ограничивает изменение выбранным id.
  // select возвращает изменённую запись с платформой. Доступ к строке проверяет RLS.

  if (error) {
    throw new Error(`Не удалось изменить игру: ${error.message}`)
  }
  // Обрабатываю ошибку выполнения запроса.

  if (!data) {
    throw new Error('Игра не найдена или недоступна.')
  }
  // Даже без ошибки API может не быть затронутой строки: она отсутствует или скрыта RLS.
  // Такой результат не выдаю за успешное изменение.

  return fromRow(data)
  // Возвращаю обновлённую игру. Дополнительное чтение перед переходом делает EditGamePage.
}

export async function deleteGame(id: string): Promise<void> {
  // Удаляю игру по id. Promise<void> означает, что полезные данные наружу не возвращаю.
  const { data, error } = await getSupabase()
    .from('games')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle()
  // delete удаляет строку, eq задаёт её id, select возвращает id действительно удалённой игры.
  // Это позволяет отличить удаление записи от запроса, который не затронул ни одной строки.

  if (error) {
    throw new Error(`Не удалось удалить игру: ${error.message}`)
  }
  // При ошибке страница карточки покажет сообщение и позволит повторить удаление.

  if (!data) {
    throw new Error('Игра не найдена или недоступна.')
  }
  // Без возвращённого id удаление не считаю подтверждённым.
  // При успехе функция завершается; GameDetailsPage возвращает меня к списку игр.
}
