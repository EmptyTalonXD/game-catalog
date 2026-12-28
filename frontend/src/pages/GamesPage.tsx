import { useState } from 'react'
import { Link } from 'react-router'
import { GameCard } from '../components/GameCard'
import { GameFiltersForm } from '../components/GameFiltersForm'
import { GameSummaryPanel } from '../components/GameSummaryPanel'
import { useGames } from '../hooks/useGames'
import type { GameFilters } from '../services/games'
import { emptyGameFilters } from '../services/games'

type GamesPageProps = {
  userId: string | null
  accessToken: string
}

export function GamesPage({ userId, accessToken }: GamesPageProps) {
  const [appliedFilters, setAppliedFilters] = useState<GameFilters>(
    () => ({ ...emptyGameFilters })
  )
  const { load, retry } = useGames(userId, appliedFilters)
  const pending = load.status === 'loading'
  const hasFilters = appliedFilters.status !== 'all' || appliedFilters.platformId !== 'all'

  function applyFilters(filters: GameFilters) {
    setAppliedFilters({ ...filters })
    retry()
  }

  return (
    <section>
      <h1>Мои игры</h1>
      <Link to="/games/new">Добавить игру</Link>

      <GameFiltersForm
        key={JSON.stringify(appliedFilters)}
        value={appliedFilters}
        pending={pending}
        onApply={applyFilters}
      />

      {load.status === 'error' && (
        <div>
          <p className="form-error" role="alert">{load.message}</p>
          <button type="button" onClick={retry}>Повторить загрузку игр</button>
        </div>
      )}

      {load.status === 'success' && (
        <>
          <GameSummaryPanel filters={appliedFilters} accessToken={accessToken} />
          {/* Отправляю только применённые фильтры; сами строки для расчёта Node загружает из базы. */}
          {load.data.length === 0
            ? hasFilters
              ? (
                <div>
                  <p>Нет игр, соответствующих выбранным фильтрам.</p>
                  <button type="button" onClick={() => applyFilters(emptyGameFilters)}>
                    Сбросить фильтры
                  </button>
                </div>
              )
              : <p>Игр пока нет. Добавьте первую игру.</p>
            : (
              <div className="game-list">
                {load.data.map((game) => <GameCard key={game.id} game={game} />)}
              </div>
            )}
        </>
      )}
    </section>
  )
}
