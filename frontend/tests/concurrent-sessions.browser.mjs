// Ручная проверка ЛР 9 в dev-режиме Vite. В сборку сайта этот файл не включается.
// Запускаю отдельно в обычном окне и инкогнито; каждый запуск использует только свою сессию.
import { getSupabase } from '../src/lib/supabase.ts'

export async function run(label, startAt) {
  if (!['А', 'Б'].includes(label)) throw new Error('Укажите метку А или Б кириллицей.')
  const target = Date.parse(startAt)
  if (!Number.isFinite(target) || target < Date.now() + 1000 || target > Date.now() + 300000) {
    throw new Error('Укажите общее время старта в будущем, не дальше пяти минут.')
  }
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)))
  const check = (condition, message) => { if (!condition) throw new Error(message) }
  console.log(label, '— ожидаю общий старт:', new Date(target).toISOString())
  await delay(target - Date.now())

  const supabase = getSupabase()
  const { data, error } = await supabase.auth.getSession()
  check(!error && data.session, 'В этом окне требуется действующая сессия.')
  const { access_token: token, user } = data.session
  const api = import.meta.env.VITE_API_BASE_URL
  check(api, 'Не настроен адрес API.')

  async function request(path, body) {
    const response = await fetch(new URL(path, api), {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      credentials: 'omit',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    })
    const payload = await response.json()
    check(response.ok, `Неожиданный HTTP ${response.status}: ${payload.error?.message ?? 'ошибка API'}`)
    return { status: response.status, data: payload.data }
  }

  let temporaryId
  let expected
  let firstRequestAt
  let lastResponseAt
  try {
    const created = await request('/api/games', {
      title: `ЛР 9 — параллельная проверка ${label}`,
      description: '', platform: 'pc', genre: 'Тест', status: 'paused',
      rating: label === 'А' ? 2 : 9, achievementProgress: 0, note: '',
    })
    temporaryId = created.data?.id
    check(created.status === 201 && temporaryId, 'Создание не вернуло 201 и идентификатор.')
    check(created.data.owner_id === user.id, 'В ответе создания указан другой владелец.')

    // Независимый эталон: читаю свои строки напрямую под RLS, не через проверяемый Node API.
    const snapshot = await supabase.from('games').select('status,rating', { count: 'exact' })
      .eq('platform_id', 'pc').eq('status', 'paused')
    check(!snapshot.error && snapshot.data && snapshot.count === snapshot.data.length,
      'Не удалось прочитать полный эталонный набор. Остановите проверку и сообщите об ошибке.')
    const ratings = snapshot.data.filter((row) => row.rating !== null).map((row) => row.rating)
    expected = {
      total: snapshot.data.length,
      completed: snapshot.data.filter((row) => row.status === 'completed').length,
      averageRating: ratings.length
        ? Math.round(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length * 100) / 100
        : null,
    }

    // Второй общий рубеж даёт обоим окнам время завершить создание и чтение эталона.
    const summariesAt = target + 15000
    check(Date.now() < summariesAt, 'Подготовка заняла больше 15 секунд. Повторите с новым временем старта.')
    await delay(summariesAt - Date.now())
    firstRequestAt = new Date().toISOString()
    const results = await Promise.all(Array.from({ length: 6 }, () =>
      request('/api/summary?status=paused&platformId=pc')))
    lastResponseAt = new Date().toISOString()
    for (const result of results) {
      check(result.status === 200 && result.data &&
        result.data.total === expected.total && result.data.completed === expected.completed &&
        result.data.averageRating === expected.averageRating, 'Сводка не совпала со своими строками Supabase.')
    }
  } finally {
    if (temporaryId) {
      const removed = await supabase.from('games').delete()
        .eq('id', temporaryId).eq('owner_id', user.id).select('id').maybeSingle()
      check(!removed.error && removed.data?.id === temporaryId,
        `Не удалось удалить временную игру ${temporaryId}. Проверьте её вручную.`)
    }
  }

  console.table([
    { проверка: `${label}: создание 201 и свой владелец`, результат: 'OK' },
    { проверка: `${label}: шесть параллельных сводок совпали с эталоном`, результат: 'OK' },
    { проверка: `${label}: временная игра удалена`, результат: 'OK' },
  ])
  console.log(label, '— интервал запросов:', firstRequestAt, '→', lastResponseAt)
  console.log(label, '— проверенная сводка:', expected)
}
// Временные записи имеют разные оценки А/Б, чтобы чужая сводка легче обнаруживалась.
// Реальные JWT не печатаю и не передаю между окнами; прежние игры не изменяю.
