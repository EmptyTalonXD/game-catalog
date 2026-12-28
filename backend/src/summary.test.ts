import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateGameSummary } from './summary.js'
import type { SummaryGame } from './summary.js'
// Проверяю предметные правила встроенным node:test без Express и реальной базы.

test('Пустой набор: нет игр, пройденных и средней оценки', () => {
  assert.deepEqual(calculateGameSummary([]), {
    total: 0, completed: 0, averageRating: null,
  })
})

test('Среднее исключает null, количество пройденных зависит от статуса', () => {
  const result = calculateGameSummary([
    { status: 'completed', rating: 8 },
    { status: 'playing', rating: null },
    { status: 'planned', rating: 10 },
  ])
  assert.deepEqual(result, { total: 3, completed: 1, averageRating: 9 })
})

test('Игры без оценок учитываются, но среднее остаётся null', () => {
  assert.deepEqual(calculateGameSummary([
    { status: 'completed', rating: null },
    { status: 'dropped', rating: null },
  ]), { total: 2, completed: 1, averageRating: null })
})

test('Граничные оценки 1 и 10 допустимы, paused не считается completed', () => {
  assert.deepEqual(calculateGameSummary([
    { status: 'paused', rating: 1 },
    { status: 'completed', rating: 10 },
  ]), { total: 2, completed: 1, averageRating: 5.5 })
})

test('Среднее округляется до двух знаков, исходные данные не меняются', () => {
  const items: readonly SummaryGame[] = Object.freeze([
    Object.freeze({ status: 'planned', rating: 7 }),
    Object.freeze({ status: 'playing', rating: 8 }),
    Object.freeze({ status: 'completed', rating: 8 }),
  ])
  const before = structuredClone(items)
  assert.deepEqual(calculateGameSummary(items), {
    total: 3, completed: 1, averageRating: 7.67,
  })
  assert.deepEqual(items, before)
})
