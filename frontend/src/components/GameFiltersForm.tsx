import { useState } from 'react'
import type { FormEvent } from 'react'
import { usePlatforms } from '../hooks/usePlatforms'
import type { GameFilters } from '../services/games'
import { emptyGameFilters } from '../services/games'

type GameFiltersFormProps = {
  value: GameFilters
  pending: boolean
  onApply: (filters: GameFilters) => void
}

export function GameFiltersForm({ value, pending, onApply }: GameFiltersFormProps) {
  const [draft, setDraft] = useState<GameFilters>(() => ({ ...value }))
  const { load, retry } = usePlatforms()
  const platforms = load.status === 'success' ? load.data : []
  const selectedPlatformExists = draft.platformId === 'all' || platforms.some(
    (platform) => platform.id === draft.platformId
  )

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !selectedPlatformExists) return
    onApply({ ...draft })
  }

  function reset() {
    if (pending) return
    setDraft({ ...emptyGameFilters })
    onApply({ ...emptyGameFilters })
  }

  return (
    <form className="game-filter" aria-label="Фильтры игр" onSubmit={submit}>
      <div className="filter-field">
        <label htmlFor="status-filter">Статус прохождения</label>
        <select
          id="status-filter"
          value={draft.status}
          disabled={pending}
          onChange={(event) => {
            const status = event.target.value
            if (
              status === 'all' || status === 'planned' || status === 'playing' ||
              status === 'completed' || status === 'paused' || status === 'dropped'
            ) {
              setDraft({ ...draft, status })
            }
          }}
        >
          <option value="all">Все</option>
          <option value="planned">В планах</option>
          <option value="playing">Играю</option>
          <option value="completed">Пройдена</option>
          <option value="paused">Отложена</option>
          <option value="dropped">Брошена</option>
        </select>
      </div>

      <div className="filter-field">
        <label htmlFor="platform-filter">Платформа</label>
        <select
          id="platform-filter"
          value={draft.platformId}
          disabled={pending || load.status !== 'success'}
          onChange={(event) => setDraft({ ...draft, platformId: event.target.value })}
        >
          <option value="all">Все платформы</option>
          {!selectedPlatformExists && (
            <option value={draft.platformId} disabled>
              Текущий код: {draft.platformId} — выберите доступную платформу
            </option>
          )}
          {platforms.map((platform) => (
            <option key={platform.id} value={platform.id}>{platform.name}</option>
          ))}
        </select>
      </div>

      <button type="submit" disabled={pending || !selectedPlatformExists}>
        Применить
      </button>
      <button type="button" disabled={pending} onClick={reset}>Сбросить</button>

      {pending && <p className="filter-message" role="status">Загружаем игры…</p>}
      {load.status === 'loading' && (
        <p className="filter-message" role="status">Загружаем платформы…</p>
      )}
      {load.status === 'error' && (
        <div className="filter-message">
          <p role="alert">{load.message}</p>
          <button type="button" disabled={pending} onClick={retry}>Повторить загрузку платформ</button>
        </div>
      )}
      {load.status === 'success' && !selectedPlatformExists && (
        <p className="filter-message" role="alert">
          Выбранная платформа недоступна. Выберите другую или сбросьте фильтры.
        </p>
      )}
    </form>
  )
}
