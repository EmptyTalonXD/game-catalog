import { useNavigate, useParams } from 'react-router'
import { GameForm } from '../components/GameForm'
import { GameLoader } from '../components/GameLoader'
import type { Game, GameDraft } from '../types/game'
import { useIsMounted } from '../hooks/useIsMounted'
import { getGame, updateGame } from '../services/games'

export function EditGamePage() {
  const { id } = useParams()
  return (
    <GameLoader id={id ?? ''}>
      {(game) => <GameEditor key={game.id} game={game} />}
    </GameLoader>
  )
}

function GameEditor({ game }: { game: Game }) {
  const navigate = useNavigate()
  const mounted = useIsMounted()

  const initialValues: GameDraft = {
    title: game.title,
    description: game.description,
    platform: game.platform,
    genre: game.genre,
    status: game.status,
    rating: game.rating,
    achievementProgress: game.achievementProgress,
    note: game.note,
  }

  return (
    <section>
      <h1>Редактирование игры</h1>

      <GameForm
        key={game.id}
        initialValues={initialValues}
        onSave={async (draft) => {
          await updateGame(game.id, draft)
          if (!mounted.current) return
          try {
            const confirmed = await getGame(game.id)
            if (!confirmed) throw new Error('Игра недоступна для чтения.')
          } catch {
            throw new Error(
              'Изменения сохранены, но загрузить игру не удалось. Повторите сохранение.'
            )
          }
          if (mounted.current) navigate(`/games/${game.id}`)
        }}
        onCancel={() => navigate(`/games/${game.id}`)}
      />
    </section>
  )
}
