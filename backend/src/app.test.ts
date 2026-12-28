import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import express from 'express'
import { createApp, handleApiError } from './app.js'

async function withApi(run: (baseUrl: string) => Promise<void>, app = createApp('http://localhost:5173')) {
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    await run(`http://127.0.0.1:${address.port}`)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  }
}
// Проверяю реальные HTTP-запросы на свободном локальном порту и закрываю сервер после проверки.

function post(baseUrl: string, body: unknown, kind = 'games') {
  return fetch(`${baseUrl}/api/summary/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  })
}

test('Health возвращает только status; CORS содержит настроенный origin', async () => {
  await withApi(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
      signal: AbortSignal.timeout(5000),
    })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { status: 'ok' })
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  })
})

test('Корректное тело возвращает 200 и рассчитанный конверт data', async () => {
  await withApi(async (baseUrl) => {
    const response = await post(baseUrl, { items: [
      { status: 'completed', rating: 8 },
      { status: 'playing', rating: null },
      { status: 'planned', rating: 10 },
    ] })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { data: {
      total: 3, completed: 1, averageRating: 9,
    } })
  })
})

test('Пустой набор и граница 500 элементов принимаются', async () => {
  await withApi(async (baseUrl) => {
    const empty = await post(baseUrl, { items: [] })
    assert.equal(empty.status, 200)
    assert.deepEqual(await empty.json(), { data: { total: 0, completed: 0, averageRating: null } })
    const boundary = await post(baseUrl, { items: Array.from({ length: 500 }, () => ({
      status: 'completed', rating: 1,
    })) })
    assert.equal(boundary.status, 200)
    assert.deepEqual(await boundary.json(), { data: { total: 500, completed: 500, averageRating: 1 } })
  })
})

test('Неверные поля, типы, оценки и лишние данные дают JSON 400', async () => {
  const invalidBodies: unknown[] = [
    null, [], {}, { items: null }, { items: [null] }, { items: [{}] },
    { items: [{ status: 'unknown', rating: null }] },
    { items: [{ status: 'playing' }] },
    { items: [{ status: 'playing', rating: '8' }] },
    { items: [{ status: 'playing', rating: false }] },
    { items: [{ status: 'playing', rating: 0 }] },
    { items: [{ status: 'playing', rating: 11 }] },
    { items: [{ status: 'playing', rating: null, owner_id: 'not-needed' }] },
    { items: [], total: 100 },
    { items: Array.from({ length: 501 }, () => ({ status: 'playing', rating: null })) },
  ]
  await withApi(async (baseUrl) => {
    for (const body of invalidBodies) {
      const response = await post(baseUrl, body)
      assert.equal(response.status, 400)
      const payload = await response.json()
      assert.equal(payload.error.code, 'VALIDATION_ERROR')
      assert.equal(typeof payload.error.message, 'string')
      assert.deepEqual(Object.keys(payload), ['error'])
    }
  })
})

test('Ошибка синтаксиса JSON обрабатывается до маршрута и возвращает JSON 400', async () => {
  await withApi(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/summary/games`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: '{"items":', signal: AbortSignal.timeout(5000),
    })
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: {
      code: 'VALIDATION_ERROR', message: 'Некорректный JSON в теле запроса.',
    } })
  })
})

test('Большое тело ограничено 100 КБ и возвращает JSON 413', async () => {
  await withApi(async (baseUrl) => {
    const response = await post(baseUrl, { items: [], padding: 'x'.repeat(110 * 1024) })
    assert.equal(response.status, 413)
    const payload = await response.json()
    assert.equal(payload.error.code, 'PAYLOAD_TOO_LARGE')
  })
})

test('Неизвестные kind, путь и метод возвращают JSON 404', async () => {
  await withApi(async (baseUrl) => {
    const responses = [
      await post(baseUrl, { items: [] }, 'tasks'),
      await fetch(`${baseUrl}/missing`, { signal: AbortSignal.timeout(5000) }),
      await fetch(`${baseUrl}/api/summary/games`, { signal: AbortSignal.timeout(5000) }),
    ]
    for (const response of responses) {
      assert.equal(response.status, 404)
      assert.equal((await response.json()).error.code, 'NOT_FOUND')
    }
  })
})

test('CORS отвечает на предварительный запрос POST', async () => {
  await withApi(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/summary/games`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type',
      },
      signal: AbortSignal.timeout(5000),
    })
    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
    assert.match(response.headers.get('access-control-allow-methods') ?? '', /POST/)
    assert.equal(response.headers.get('access-control-allow-headers'), 'Content-Type')
  })
})

test('Общий обработчик непредвиденной ошибки выдаёт безопасный JSON 500', async (context) => {
  context.mock.method(console, 'error', () => {})
  const app = express()
  app.get('/failure', () => { throw new Error('PRIVATE TEST DETAILS') })
  app.use(handleApiError)
  // Ошибку создаю только в тестовом приложении: диагностического маршрута в основном API нет.
  await withApi(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/failure`, { signal: AbortSignal.timeout(5000) })
    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), { error: {
      code: 'INTERNAL_ERROR', message: 'Ошибка сервера.',
    } })
  }, app)
})
