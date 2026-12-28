import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import express from 'express'
import { createApp, handleApiError } from './app.js'
import { createSupabaseAccess } from './supabase.js'
import { readConfig } from './config.js'
import type { ApiConfig } from './config.js'
import { mapSupabaseError } from './games.js'

const config: ApiConfig = {
  supabaseUrl: 'https://example.invalid',
  publishableKey: 'sb_publishable_test_fixture',
  frontendOrigin: 'http://localhost:5173',
}
const users: Record<string, string> = { 'fixture-a': 'user-a', 'fixture-b': 'user-b' }
const draft = { title: 'Test game', description: '', platform: 'pc', genre: 'RPG',
  status: 'completed', rating: 8, achievementProgress: 0, note: '' }
type Call = { path: string; token: string; method: string; query: URLSearchParams; body: Record<string, unknown> | null }
function fixture(pageLimit = 500, rows = [
  { id: '1', owner_id: 'user-a', platform_id: 'pc', status: 'completed', rating: 8 },
  { id: '2', owner_id: 'user-a', platform_id: 'switch', status: 'planned', rating: 10 },
  { id: '3', owner_id: 'user-b', platform_id: 'pc', status: 'playing', rating: null },
]) {
  const calls: Call[] = []
  const fakeFetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
    const body = request.method === 'POST' ? await request.json() as Record<string, unknown> : null
    calls.push({ path: url.pathname, token, method: request.method, query: url.searchParams, body })
    // Задержка заставляет два тестовых пользователя реально пересечься во времени.
    if (token === 'fixture-a') await new Promise((resolve) => setTimeout(resolve, 5))
    if (url.pathname === '/auth/v1/user') {
      return Response.json(users[token] ? { id: users[token], role: 'authenticated' }
        : { code: 'bad_jwt', msg: 'PRIVATE AUTH DETAILS' }, { status: users[token] ? 200 : 401 })
    }
    if (request.method === 'POST') {
      if (body?.owner_id !== users[token]) return Response.json({ code: '42501' }, { status: 403 })
      return Response.json({ ...body, id: 'new-id', created_at: '2026-01-01T00:00:00Z',
        platforms: { id: body.platform_id, name: 'PC' } }, { status: 201 })
    }
    const filtered = rows.filter((row) => row.owner_id === users[token] &&
      (!url.searchParams.has('status') || url.searchParams.get('status') === 'eq.' + row.status) &&
      (!url.searchParams.has('platform_id') || url.searchParams.get('platform_id') === 'eq.' + row.platform_id))
    const offset = Number(url.searchParams.get('offset') ?? 0)
    const limit = Math.min(Number(url.searchParams.get('limit') ?? 500), pageLimit)
    const page = filtered.slice(offset, offset + limit)
    return Response.json(page, { headers: {
      'Content-Range': page.length ? offset + '-' + (offset + page.length - 1) + '/' + filtered.length : '*/' + filtered.length,
    } })
  }
  return { calls, access: createSupabaseAccess(config, fakeFetch) }
}

async function withApi(run: (base: string) => Promise<void>, app = createApp(config, fixture().access)) {
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    await run('http://127.0.0.1:' + address.port)
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
}
function call(base: string, path: string, token?: string, body?: unknown) {
  return fetch(base + path, { method: body === undefined ? 'GET' : 'POST',
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(5000) })
}

test('Окружение требует URL и publishable key; secret key не принимается', () => {
  assert.throws(() => readConfig({}), /SUPABASE_PUBLISHABLE_KEY/)
  assert.throws(() => readConfig({ SUPABASE_PUBLISHABLE_KEY: 'sb_secret_PRIVATE' }), (error: unknown) =>
    error instanceof Error && !error.message.includes('PRIVATE'))
  assert.throws(() => readConfig({ SUPABASE_PUBLISHABLE_KEY: config.publishableKey }), /SUPABASE_URL/)
  assert.throws(() => readConfig({ NODE_ENV: 'production', SUPABASE_URL: config.supabaseUrl,
    SUPABASE_PUBLISHABLE_KEY: config.publishableKey }), /FRONTEND_ORIGIN/)
  assert.equal(readConfig({ NODE_ENV: 'production', SUPABASE_URL: config.supabaseUrl,
    SUPABASE_PUBLISHABLE_KEY: config.publishableKey,
    FRONTEND_ORIGIN: 'https://catalog.example.invalid' }).frontendOrigin, 'https://catalog.example.invalid')
  assert.deepEqual(readConfig({ SUPABASE_URL: config.supabaseUrl,
    SUPABASE_PUBLISHABLE_KEY: config.publishableKey }), config)
})

test('Health публичный; CORS допускает Authorization и Content-Type', async () => {
  const f = fixture()
  await withApi(async (base) => {
    const response = await call(base, '/api/health')
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { status: 'ok' })
    assert.equal(f.calls.length, 0)
    const preflight = await fetch(base + '/api/games', { method: 'OPTIONS', headers: {
      Origin: config.frontendOrigin, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Authorization,Content-Type',
    } })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), config.frontendOrigin)
    assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /Authorization/)
  }, createApp(config, f.access))
})

test('Оба предметных маршрута без токена и с неверным токеном дают безопасный 401', async () => {
  await withApi(async (base) => {
    for (const token of [undefined, 'not-valid']) {
      for (const response of [await call(base, '/api/games', token, draft), await call(base, '/api/summary', token)]) {
        assert.equal(response.status, 401)
        const text = await response.text()
        assert.match(text, /UNAUTHORIZED/)
        assert.doesNotMatch(text, /PRIVATE|not-valid|stack/)
      }
    }
    const badHeader = await fetch(base + '/api/summary', { headers: { Authorization: 'Basic fixture-a' } })
    assert.equal(badHeader.status, 401)
  })
})

test('POST создаёт игру с проверенным владельцем и возвращает 201, связь и 0%', async () => {
  const f = fixture()
  await withApi(async (base) => {
    const response = await call(base, '/api/games', 'fixture-b', { ...draft, title: '  Test game  ' })
    assert.equal(response.status, 201)
    const { data } = await response.json()
    assert.equal(data.owner_id, 'user-b')
    assert.equal(data.title, 'Test game')
    assert.equal(data.achievement_progress, 0)
    assert.equal(data.platforms.name, 'PC')
    const insertion = f.calls.find((item) => item.method === 'POST')
    assert.equal(insertion?.token, 'fixture-b')
    assert.equal(insertion?.body?.owner_id, 'user-b')
    assert.equal(Object.hasOwn(insertion?.body ?? {}, 'id'), false)
  }, createApp(config, f.access))
})

test('Подмена owner_id, служебные поля и неверные значения отклоняются до записи', async () => {
  const f = fixture()
  await withApi(async (base) => {
    for (const body of [
      null, [], {}, { ...draft, owner_id: 'user-a' }, { ...draft, id: 'another' },
      { ...draft, created_at: 'yesterday' }, { ...draft, rating: 11 },
      { ...draft, achievementProgress: -1 }, { ...draft, title: 'x' },
      { ...draft, genre: ' ' }, { ...draft, status: 'unknown' }, { ...draft, rating: '8' },
    ]) {
      const response = await call(base, '/api/games', 'fixture-b', body)
      assert.equal(response.status, 400)
      assert.equal((await response.json()).error.code, 'VALIDATION_ERROR')
    }
    assert.equal(f.calls.some((item) => item.method === 'POST'), false)
  }, createApp(config, f.access))
})

test('GET сводки читает БД и применяет оба фильтра; массив из браузера не нужен', async () => {
  const f = fixture()
  await withApi(async (base) => {
    assert.deepEqual(await (await call(base, '/api/summary', 'fixture-a')).json(),
      { data: { total: 2, completed: 1, averageRating: 9 } })
    assert.deepEqual(await (await call(base, '/api/summary?status=completed&platformId=pc', 'fixture-a')).json(),
      { data: { total: 1, completed: 1, averageRating: 8 } })
    assert.deepEqual(await (await call(base, '/api/summary?status=completed&platformId=switch', 'fixture-a')).json(),
      { data: { total: 0, completed: 0, averageRating: null } })
    for (const query of ['owner_id=user-b', 'status=unknown', 'status=playing&status=planned', 'platformId=']) {
      assert.equal((await call(base, '/api/summary?' + query, 'fixture-a')).status, 400)
    }
  }, createApp(config, f.access))
})

test('Сводка дочитывает больше 500 строк и учитывает меньший лимит ответа проекта', async () => {
  const rows = Array.from({ length: 503 }, (_, i) => ({
    id: String(i), owner_id: 'user-a', platform_id: 'pc', status: 'completed', rating: 10,
  }))
  for (const limit of [500, 200]) {
    const f = fixture(limit, rows)
    await withApi(async (base) => {
      const response = await call(base, '/api/summary', 'fixture-a')
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { data: { total: 503, completed: 503, averageRating: 10 } })
      assert.equal(f.calls.filter((item) => item.path === '/rest/v1/games').length, Math.ceil(503 / limit))
    }, createApp(config, f.access))
  }
})

test('Параллельные A и B сохраняют отдельные токены и результаты, включая вставку', async () => {
  const f = fixture()
  await withApi(async (base) => {
    const [a, b, createdA, createdB] = await Promise.all([
      call(base, '/api/summary', 'fixture-a'), call(base, '/api/summary', 'fixture-b'),
      call(base, '/api/games', 'fixture-a', draft), call(base, '/api/games', 'fixture-b', draft),
    ])
    assert.deepEqual((await a.json()).data, { total: 2, completed: 1, averageRating: 9 })
    assert.deepEqual((await b.json()).data, { total: 1, completed: 0, averageRating: null })
    assert.equal((await createdA.json()).data.owner_id, 'user-a')
    assert.equal((await createdB.json()).data.owner_id, 'user-b')
    for (const item of f.calls.filter((item) => item.path === '/rest/v1/games')) {
      assert.ok(users[item.token])
      if (item.body) assert.equal(item.body.owner_id, users[item.token])
    }
  }, createApp(config, f.access))
})

test('Старый POST сводки удалён; неизвестные маршруты и методы дают JSON 404', async () => {
  await withApi(async (base) => {
    for (const response of [await call(base, '/api/summary/games', 'fixture-a', { items: [] }),
      await call(base, '/missing'), await call(base, '/api/games')]) {
      assert.equal(response.status, 404)
      assert.equal((await response.json()).error.code, 'NOT_FOUND')
    }
  })
})

test('Некорректный JSON и тело сверх 100 КБ дают 400 и 413', async () => {
  await withApi(async (base) => {
    const response = await fetch(base + '/api/games', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fixture-a' }, body: '{"title":' })
    assert.equal(response.status, 400)
    assert.equal((await call(base, '/api/games', 'fixture-a', { padding: 'x'.repeat(110 * 1024) })).status, 413)
  })
})

test('Известные ошибки БД безопасно отображаются; недоступность не превращается в 400', () => {
  for (const [code, expected] of [['23503', 400], ['23514', 400], ['23505', 409], ['42501', 403], ['unknown', 500]] as const) {
    assert.equal(mapSupabaseError({ code }).status, expected)
  }
})

test('Общий обработчик не раскрывает внутренние подробности при 500', async (context) => {
  context.mock.method(console, 'error', () => {})
  const app = express()
  app.get('/failure', () => { throw new Error('PRIVATE TEST DETAILS') })
  app.use(handleApiError)
  await withApi(async (base) => {
    const response = await call(base, '/failure')
    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), { error: { code: 'INTERNAL_ERROR', message: 'Ошибка сервера.' } })
  }, app)
})
// HTTP-проверки используют настоящий SDK Supabase с подменённой сетью; реальных токенов/аккаунтов здесь нет.
// Проверку живых RLS и двух настоящих сессий выполняю отдельно через интерфейс.
