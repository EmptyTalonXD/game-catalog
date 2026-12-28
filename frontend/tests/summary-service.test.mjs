import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('../src/services/summary.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
})
const { getGameSummary, parseGameSummary } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
)
// Проверяю настоящий сервис. В тестах явно передаю базовый URL и подменяю только fetch.

const apiBase = 'http://localhost:3000'
const game = {
  id: 'test-id', title: 'Private title', description: '', platform: 'pc', platformName: 'PC',
  genre: 'Test', status: 'completed', rating: 8, achievementProgress: 0, note: 'Private note',
}

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  })
}

test('Сводка отправляет только status и rating, без cookies и Authorization', async (context) => {
  const calls = []
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    return reply({ data: { total: 1, completed: 1, averageRating: 8 } })
  })
  assert.deepEqual(await getGameSummary([game], undefined, `${apiBase}/`), {
    total: 1, completed: 1, averageRating: 8,
  })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, `${apiBase}/api/summary/games`)
  assert.equal(calls[0].options.method, 'POST')
  assert.deepEqual(calls[0].options.headers, { 'Content-Type': 'application/json' })
  assert.equal(calls[0].options.credentials, 'omit')
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    items: [{ status: 'completed', rating: 8 }],
  })
})

test('Ответ пустого набора сохраняет нули и null', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => reply({
    data: { total: 0, completed: 0, averageRating: null },
  }))
  assert.deepEqual(await getGameSummary([], undefined, apiBase), {
    total: 0, completed: 0, averageRating: null,
  })
})

test('Некорректная структура и показатели API отклоняются', () => {
  const invalid = [
    null, {}, { data: [] },
    { data: { total: -1, completed: 0, averageRating: null } },
    { data: { total: 1.5, completed: 0, averageRating: null } },
    { data: { total: 1, completed: 2, averageRating: 8 } },
    { data: { total: 1, completed: 0, averageRating: 0 } },
    { data: { total: 1, completed: 0, averageRating: Infinity } },
    { data: { total: 0, completed: 0, averageRating: 8 } },
  ]
  for (const payload of invalid) {
    assert.throws(() => parseGameSummary(payload), /некорректн/)
  }
})

test('Ошибка API сохраняет сообщение, а не-JSON ответ не считается сводкой', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => reply({
    error: { code: 'VALIDATION_ERROR', message: 'Проверьте поля элементов.' },
  }, 400))
  await assert.rejects(getGameSummary([game], undefined, apiBase), /Проверьте поля элементов/)

  fetchMock.mock.mockImplementation(async () => new Response('<html>Not found</html>', { status: 404 }))
  await assert.rejects(getGameSummary([game], undefined, apiBase), /HTTP 404/)

  fetchMock.mock.mockImplementation(async () => new Response('<html>Wrong server</html>', { status: 200 }))
  await assert.rejects(getGameSummary([game], undefined, apiBase), /некорректный ответ/)
})

test('Недоступный backend даёт сообщение о доступности API', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch') })
  await assert.rejects(getGameSummary([game], undefined, apiBase), /API сводки недоступен/)
})

test('Пустой или неверный адрес API обнаруживается до fetch', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Fetch must not be called')
  })
  for (const address of ['', 'relative-path', 'file:///tmp', `${apiBase}/api`, `${apiBase}?debug=1`]) {
    await assert.rejects(getGameSummary([game], undefined, address), /VITE_API_BASE_URL/)
  }
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('Отмена страницы передаётся как отмена, а не ошибка недоступности', async (context) => {
  const controller = new AbortController()
  controller.abort()
  context.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.signal.aborted, true)
    throw new DOMException('Запрос отменён', 'AbortError')
  })
  await assert.rejects(getGameSummary([game], controller.signal, apiBase), { name: 'AbortError' })
})

test('Набор ограничен 500 играми, размер ответа соответствует отправленным данным', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => reply({
    data: { total: 0, completed: 0, averageRating: null },
  }))
  await assert.rejects(getGameSummary(Array(501).fill(game), undefined, apiBase), /до 500 игр/)
  assert.equal(fetchMock.mock.callCount(), 0)
  await assert.rejects(getGameSummary([game], undefined, apiBase), /другого количества игр/)
})
