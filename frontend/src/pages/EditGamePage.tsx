import { Link, useNavigate, useParams } from 'react-router'
import { GameForm } from '../components/GameForm'
import type { Game, GameDraft } from '../types/game'
import { useIsMounted } from '../hooks/useIsMounted'

type EditGamePageProps = {
  games: Game[]
  onUpdate: (id: string, draft: GameDraft) => Promise<void>
}

export function EditGamePage({
  games,
  onUpdate,
}: EditGamePageProps) {
  const { id } = useParams()
  const navigate = useNavigate()
  const mounted = useIsMounted()
  const game = games.find((item) => item.id === id)

  if (!game) {
    return (
      <section>
        <h1>Игра не найдена</h1>
        <p>Невозможно отредактировать отсутствующую игру.</p>
        <Link to="/games">К списку игр</Link>
      </section>
    )
  }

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
          await onUpdate(game.id, draft)
          if (mounted.current) navigate(`/games/${game.id}`)
        }}
        onCancel={() => navigate(`/games/${game.id}`)}
      />
    </section>
  )
}
