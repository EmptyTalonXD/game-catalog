import { useEffect, useRef, useState } from 'react'
import type { GameFilters } from '../services/games'
import { useIsMounted } from '../hooks/useIsMounted'
import { getGameSummary } from '../services/summary'
import type { GameSummary } from '../services/summary'

type SummaryState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'success'; data: GameSummary }
  | { status: 'error'; message: string }
// Различаю начальное состояние, ожидание, готовый результат и ошибку.

export function GameSummaryPanel({ filters, accessToken }: { filters: GameFilters; accessToken: string }) {
  const [state, setState] = useState<SummaryState>({ status: 'idle' })
  const controller = useRef<AbortController | null>(null)
  const calculating = useRef(false)
  const mounted = useIsMounted()
  const pending = state.status === 'pending'

  useEffect(() => {
    return () => controller.current?.abort()
  }, [])
  // При уходе со страницы или смене списка отменяю незавершённый запрос.

  async function calculate() {
    if (calculating.current) return
    calculating.current = true
    const request = new AbortController()
    controller.current = request
    setState({ status: 'pending' })
    // Сразу блокирую двойное нажатие и очищаю предыдущий результат на время нового расчёта.

    try {
      const data = await getGameSummary(filters, accessToken, request.signal)
      if (mounted.current) setState({ status: 'success', data })
    } catch (error: unknown) {
      if (request.signal.aborted || !mounted.current) return
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Не удалось рассчитать сводку.',
      })
    } finally {
      calculating.current = false
    }
    // Ошибка расчёта относится только к панели. Список и CRUD не зависят от ответа Node API.
  }

  return (
    <section className="game-summary" aria-labelledby="game-summary-title">
      <h2 id="game-summary-title">Сводка текущего списка</h2>
      <p>Сервер загружает ваши игры из базы с учётом применённых фильтров.</p>
      <button type="button" disabled={pending} onClick={() => void calculate()}>
        {pending ? 'Рассчитываем…' : state.status === 'error' ? 'Повторить расчёт' : 'Рассчитать'}
      </button>

      {state.status === 'idle' && <p>Сводка ещё не рассчитана. Нажмите «Рассчитать».</p>}
      {pending && <p role="status">Получаем сводку от API…</p>}
      {state.status === 'error' && <p className="form-error" role="alert">{state.message}</p>}

      {state.status === 'success' && (
        <dl className="summary-values" aria-live="polite">
          <div><dt>Всего игр</dt><dd>{state.data.total}</dd></div>
          <div><dt>Пройдено</dt><dd>{state.data.completed}</dd></div>
          <div>
            <dt>Средняя оценка</dt>
            <dd>{state.data.averageRating === null
              ? 'Нет оценок'
              : `${state.data.averageRating.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} / 10`}</dd>
          </div>
        </dl>
      )}
    </section>
  )
}
