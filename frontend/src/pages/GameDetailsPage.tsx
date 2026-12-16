import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Game, GameStatus } from '../types/game'
import { useIsMounted } from '../hooks/useIsMounted'

const statusLabels: Record<GameStatus, string> = {
  planned: 'В планах',
  playing: 'Играю',
  completed: 'Пройдена',
  paused: 'Отложена',
  dropped: 'Брошена',
}

type GameDetailsPageProps = {
  games: Game[]
  onDelete: (id: string) => Promise<void>
}

export function GameDetailsPage({
  games,
  onDelete,
}: GameDetailsPageProps) {
  const { id } = useParams()
  const navigate = useNavigate()
  const mounted = useIsMounted()
  const deleting = useRef(false)
  const [pending, setPending] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const game = games.find((item) => item.id === id)

  async function handleDelete() {
    if (!game || deleting.current) return
    if (!window.confirm(`Удалить игру «${game.title}»?`)) return

    deleting.current = true
    setPending(true)
    setDeleteError('')

    try {
      await onDelete(game.id)
      if (mounted.current) navigate('/games', { replace: true })
    } catch (error: unknown) {
      if (mounted.current) {
        setDeleteError(error instanceof Error
          ? error.message
          : 'Не удалось удалить игру.')
      }
    } finally {
      deleting.current = false
      if (mounted.current) setPending(false)
    }
  }

  if (!game && pending) {
    return <p role="status">Удаляем игру…</p>
  }

  if (!game) {
    return (
      <section>
        <h1>Игра не найдена</h1>
        <p>В каталоге нет игры с таким идентификатором.</p>
        <Link to="/games">К списку игр</Link>
      </section>
    )
  }

  return (
    <section>
      <h1>{game.title}</h1>
      <p>{game.description}</p>

      <dl>
        <dt>Идентификатор</dt>
        <dd>{game.id}</dd>

        <dt>Платформа</dt>
        <dd>{game.platform}</dd>

        <dt>Жанр</dt>
        <dd>{game.genre}</dd>

        <dt>Статус</dt>
        <dd>{statusLabels[game.status]}</dd>

        <dt>Оценка</dt>
        <dd>
          {game.rating === null ? 'Не выставлена' : `${game.rating}/10`}
        </dd>

        <dt>Достижения</dt>
        <dd>
          {game.achievementProgress === null
            ? 'Не указаны'
            : `${game.achievementProgress}%`}
        </dd>

        <dt>Заметка</dt>
        <dd>{game.note || 'Заметки пока нет.'}</dd>
      </dl>

      <p>
        <Link to={`/games/${game.id}/edit`}>Редактировать игру</Link>
      </p>

      <p>
        <button
          type="button"
          disabled={pending}
          onClick={handleDelete}
        >
          {pending ? 'Удаляем…' : 'Удалить игру'}
        </button>
      </p>

      {deleteError && (
        <p className="form-error" role="alert">{deleteError}</p>
      )}

      <Link to="/games">К списку игр</Link>
    </section>
  )
}
