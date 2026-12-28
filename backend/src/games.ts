import type { SupabaseClient } from '@supabase/supabase-js'
import type { GameInput, SummaryFilters } from './validation.js'
import { HttpError } from './validation.js'
import { gameStatuses } from './summary.js'
import type { SummaryGame } from './summary.js'

const gameColumns = 'id,owner_id,platform_id,title,description,genre,status,rating,achievement_progress,note,created_at,platforms(id,name)'

export function mapSupabaseError(error: { code?: string }): HttpError {
  if (error.code === '23503') return new HttpError(400, 'VALIDATION_ERROR', 'Выбранная платформа недоступна. Обновите справочник.')
  if (['23514', '23502', '22P02'].includes(error.code ?? '')) return new HttpError(400, 'VALIDATION_ERROR', 'Поля игры не соответствуют ограничениям базы.')
  if (error.code === '23505') return new HttpError(409, 'CONFLICT', 'Запись с таким уникальным значением уже существует.')
  if (error.code === '42501') return new HttpError(403, 'FORBIDDEN', 'Операция запрещена правилами доступа.')
  if (['PGRST301', 'PGRST303'].includes(error.code ?? '')) return new HttpError(401, 'UNAUTHORIZED', 'Сессия недействительна. Войдите снова.')
  return new HttpError(500, 'DATA_UNAVAILABLE', 'Не удалось выполнить запрос к данным. Повторите попытку.')
}
// Известные нарушения превращаю в безопасные ошибки; details, hint и SQL клиенту не передаю.

export async function insertGame(client: SupabaseClient, input: GameInput, userId: string) {
  const { data, error } = await client.from('games').insert({
    owner_id: userId,
    title: input.title,
    description: input.description,
    platform_id: input.platform,
    genre: input.genre,
    status: input.status,
    rating: input.rating,
    achievement_progress: input.achievementProgress,
    note: input.note,
  }).select(gameColumns).single()
  if (error) throw mapSupabaseError(error)
  if (!data) throw new HttpError(500, 'DATA_UNAVAILABLE', 'Сервер не получил созданную игру.')
  return data
}
// owner_id назначаю из проверенного user.id. WITH CHECK RLS подтверждает совпадение с auth.uid().

export async function loadSummaryGames(client: SupabaseClient, filters: SummaryFilters): Promise<SummaryGame[]> {
  const result: SummaryGame[] = []
  let offset = 0
  for (;;) {
    let query = client.from('games').select('id,status,rating', { count: 'exact' }).order('id', { ascending: true })
    if (filters.status) query = query.eq('status', filters.status)
    if (filters.platformId) query = query.eq('platform_id', filters.platformId)
    const { data, error, count } = await query.range(offset, offset + 499)
    if (error) throw mapSupabaseError(error)
    if (!data || count === null) throw new HttpError(500, 'DATA_UNAVAILABLE', 'Не удалось определить полный набор игр.')
    for (const row of data) {
      if (!gameStatuses.some((item) => item === row.status) || (row.rating !== null &&
        (typeof row.rating !== 'number' || !Number.isFinite(row.rating) || row.rating < 1 || row.rating > 10))) {
        throw new HttpError(500, 'DATA_UNAVAILABLE', 'Некорректные данные для сводки.')
      }
      result.push({ status: row.status, rating: row.rating })
    }
    offset += data.length
    if (offset >= count) return result
    if (data.length === 0) throw new HttpError(500, 'DATA_UNAVAILABLE', 'Загрузка сводки прервалась. Повторите расчёт.')
  }
}
// Иду по страницам в стабильном порядке id, смещение увеличиваю по фактическому числу строк.
// exact count помогает дочитать всё, даже если проект возвращает меньше 500 строк за запрос.
// JWT передаётся клиентом запроса, поэтому RLS ограничивает строки и их count.
