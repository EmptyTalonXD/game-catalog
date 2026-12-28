import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

async function load(path, dependencies = {}) {
  const source = (await readFile(new URL(path, import.meta.url), 'utf8'))
    .replaceAll('import.meta.env.VITE_API_BASE_URL', 'undefined')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
  })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', outputText)((name) => {
    assert.ok(Object.hasOwn(dependencies, name), 'Unexpected import: ' + name)
    return dependencies[name]
  }, module, module.exports)
  return module.exports
}
const api = await load('../src/lib/api.ts')
const service = await load('../src/services/summary.ts', { '../lib/api': api })
const base = 'https://api.example.invalid'
const all = { status: 'all', platformId: 'all' }
const summary = { total: 3, completed: 1, averageRating: 9 }

test('Сводка отправляет GET с двумя фильтрами и Bearer; массива игр, владельца и cookies нет', async (context) => {
  context.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input)
    assert.equal(url.origin, base)
    assert.equal(url.pathname, '/api/summary')
    assert.equal(url.searchParams.get('status'), 'completed')
    assert.equal(url.searchParams.get('platformId'), 'switch')
    assert.equal(url.searchParams.has('owner_id'), false)
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.headers.get('Authorization'), 'Bearer fixture-a')
    return Response.json({ data: summary })
  })
  assert.deepEqual(await service.getGameSummary({ status: 'completed', platformId: 'switch' },
    'fixture-a', undefined, base), summary)
})

test('all не отправляется в query; сводка больше 500 строк принимается', async (context) => {
  context.mock.method(globalThis, 'fetch', async (input) => {
    assert.equal(new URL(input).search, '')
    return Response.json({ data: { total: 1001, completed: 500, averageRating: null } })
  })
  assert.equal((await service.getGameSummary(all, 'fixture-a', undefined, base)).total, 1001)
  assert.deepEqual(service.parseGameSummary({ data: { total: 0, completed: 0, averageRating: null } }),
    { total: 0, completed: 0, averageRating: null })
})

test('Показатели проверяются во время выполнения', () => {
  for (const data of [null, {}, { ...summary, total: -1 }, { ...summary, total: 1.5 },
    { ...summary, completed: 4 }, { ...summary, averageRating: 0 },
    { ...summary, averageRating: '9' }, { ...summary, total: 0, completed: 0 }]) {
    assert.throws(() => service.parseGameSummary({ data }))
  }
})

test('401 предлагает повторный вход и сохраняет код; ошибки сервера и не-JSON не выдаются за успех', async (context) => {
  const mock = context.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: { code: 'UNAUTHORIZED', message: 'test' } }, { status: 401 }))
  await assert.rejects(service.getGameSummary(all, 'fixture-a', undefined, base),
    (error) => error instanceof api.ApiError && error.status === 401 && /войдите снова/.test(error.message))
  mock.mock.mockImplementation(async () => Response.json({ error: { code: 'VALIDATION_ERROR', message: 'Bad filter' } }, { status: 400 }))
  await assert.rejects(service.getGameSummary(all, 'fixture-a', undefined, base), /Bad filter/)
  mock.mock.mockImplementation(async () => new Response('Not JSON', { status: 502 }))
  await assert.rejects(service.getGameSummary(all, 'fixture-a', undefined, base), /HTTP 502/)
  mock.mock.mockImplementation(async () => Response.json({ unexpected: true }))
  await assert.rejects(service.getGameSummary(all, 'fixture-a', undefined, base), /некорректный ответ/)
})

test('Сетевой сбой даёт понятную ошибку; отменённый запрос не возвращает устаревший результат', async (context) => {
  const mock = context.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Network unavailable') })
  await assert.rejects(service.getGameSummary(all, 'fixture-a', undefined, base), /API недоступен/)
  const controller = new AbortController()
  mock.mock.mockImplementation(async () => {
    controller.abort()
    return Response.json({ data: summary })
  })
  await assert.rejects(service.getGameSummary(all, 'fixture-a', controller.signal, base),
    (error) => error.name === 'AbortError')
})

test('Некорректный origin API и пустой токен отклоняются до сети', async (context) => {
  const mock = context.mock.method(globalThis, 'fetch', async () => { throw new Error('Should not fetch') })
  for (const invalid of [undefined, 'wrong', 'ftp://example.invalid', base + '/api', 'https://user:pass@example.invalid']) {
    await assert.rejects(service.getGameSummary(all, 'fixture-a', undefined, invalid), /VITE_API_BASE_URL/)
  }
  await assert.rejects(service.getGameSummary(all, '', undefined, base),
    (error) => error instanceof api.ApiError && error.status === 401)
  await assert.rejects(api.apiFetch('https://another.invalid/api/summary', 'fixture-a', {}, base), /VITE_API_BASE_URL/)
  assert.equal(mock.mock.callCount(), 0)
})

test('Общий helper берёт токен каждого вызова, не кэширует и не позволяет заменить Authorization', async (context) => {
  const tokens = []
  context.mock.method(globalThis, 'fetch', async (_input, init) => {
    tokens.push(init.headers.get('Authorization'))
    assert.equal(init.headers.get('Content-Type'), 'application/json')
    return Response.json({ data: {} }, { status: 201 })
  })
  for (const token of ['fixture-a', 'fixture-b']) {
    await api.apiFetch('/api/games', token, { method: 'POST', body: '{}',
      headers: { Authorization: 'Bearer stale' } }, base)
  }
  assert.deepEqual(tokens, ['Bearer fixture-a', 'Bearer fixture-b'])
})
