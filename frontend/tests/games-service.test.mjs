import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'
import { createClient } from '@supabase/supabase-js'

const source = await readFile(new URL('../src/services/games.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
})

const row = {
  id: '11111111-1111-4111-8111-111111111111',
  owner_id: '22222222-2222-4222-8222-222222222222',
  platform_id: 'switch',
  title: 'Test game',
  description: '',
  genre: 'RPG',
  status: 'playing',
  rating: null,
  achievement_progress: 0,
  note: '',
  created_at: '2026-01-01T00:00:00Z',
  platforms: { id: 'switch', name: 'Nintendo Switch' },
}

function setup(response, status = 200) {
  const calls = []
  // Использую настоящий клиент Supabase, подменяя только HTTP-ответы.
  // Реальная база и настройки окружения для этих проверок не нужны.
  const client = createClient('https://example.invalid', 'test-publishable-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, options = {}) => {
        calls.push({
          url: new URL(String(input)),
          method: options.method ?? 'GET',
          body: options.body ? JSON.parse(options.body) : null,
        })
        return new Response(JSON.stringify(response), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    },
  })

  const module = { exports: {} }
  const requireDependency = (name) => {
    if (name === '../lib/api') return { apiFetch: async (path, accessToken, options) => {
      calls.push({ url: new URL(path, 'https://api.example.invalid'), method: options.method,
        body: JSON.parse(options.body), accessToken })
      if (status >= 400) throw new Error('API error')
      return response
    } }
    assert.equal(name, '../lib/supabase')
    return { getSupabase: () => client }
  }
  const execute = new Function('require', 'module', 'exports', outputText)
  execute(requireDependency, module, module.exports)
  return { service: module.exports, calls }
}

test('Два фильтра уходят в один запрос; название связи и 0% сохраняются', async () => {
  const { service, calls } = setup([row])
  const games = await service.getGames({ status: 'playing', platformId: 'switch' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url.searchParams.get('status'), 'eq.playing')
  assert.equal(calls[0].url.searchParams.get('platform_id'), 'eq.switch')
  assert.match(calls[0].url.searchParams.get('select'), /platforms\(id,name\)/)
  assert.equal(games[0].platformName, 'Nintendo Switch')
  assert.equal(games[0].achievementProgress, 0)
})

test('Каждый фильтр работает отдельно; all и пустая платформа не уходят в условия', async () => {
  for (const [filters, expectedStatus, expectedPlatform] of [
    [{ status: 'all', platformId: 'all' }, null, null],
    [{ status: 'planned', platformId: 'all' }, 'eq.planned', null],
    [{ status: 'all', platformId: 'switch' }, null, 'eq.switch'],
    [{ status: 'all', platformId: '  ' }, null, null],
  ]) {
    const { service, calls } = setup([])
    await service.getGames(filters)
    assert.equal(calls[0].url.searchParams.get('status'), expectedStatus)
    assert.equal(calls[0].url.searchParams.get('platform_id'), expectedPlatform)
  }
})

test('Чтение карточки по id не наследует условия предыдущего запроса списка', async () => {
  const { service, calls } = setup([row])
  await service.getGames({ status: 'completed', platformId: 'pc' })
  const game = await service.getGame(row.id)
  assert.equal(game.id, row.id)
  assert.equal(calls[1].url.searchParams.get('id'), `eq.${row.id}`)
  assert.equal(calls[1].url.searchParams.has('status'), false)
  assert.equal(calls[1].url.searchParams.has('platform_id'), false)
})

test('Пустой ответ карточки даёт null, некорректный id не вызывает запрос', async () => {
  const { service, calls } = setup([])
  assert.equal(await service.getGame(row.id), null)
  assert.equal(await service.getGame('missing'), null)
  assert.equal(calls.length, 1)
})

test('Отсутствующая или некорректная связь вызывает ошибку вместо пустого названия', async () => {
  for (const platforms of [null, { id: 'pc', name: 'PC' }, { id: 'switch', name: '' }]) {
    const { service } = setup([{ ...row, platforms }])
    await assert.rejects(
      service.getGames({ status: 'all', platformId: 'all' }),
      /Не удалось загрузить платформу игры/
    )
  }
})

test('Создание идёт в Node с текущим токеном, без владельца и названия связи', async () => {
  const { service, calls } = setup(row)
  const game = await service.createGame({
    title: '  Test game  ', description: '', platform: 'switch', genre: 'RPG',
    status: 'playing', rating: null, achievementProgress: 0, note: '',
    platformName: 'Не должно попасть в БД', owner_id: 'Не должно попасть в БД',
  }, 'fixture-current-session')
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].url.pathname, '/api/games')
  assert.equal(calls[0].accessToken, 'fixture-current-session')
  assert.deepEqual(calls[0].body, {
    title: '  Test game  ', description: '', platform: 'switch', genre: 'RPG',
    status: 'playing', rating: null, achievementProgress: 0, note: '',
  })
  assert.equal(game.platformName, 'Nintendo Switch')
})

test('Ошибка Data API передаётся как ошибка загрузки, а не пустой список', async () => {
  const { service } = setup({ code: '42703', message: 'Test query error' }, 400)
  await assert.rejects(
    service.getGames({ status: 'all', platformId: 'all' }),
    /Не удалось загрузить игры: Test query error/
  )
})
