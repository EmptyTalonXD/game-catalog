import { useNavigate } from 'react-router'
import { GameForm } from '../components/GameForm'
import type { GameDraft } from '../types/game'
import { useIsMounted } from '../hooks/useIsMounted'

type NewGamePageProps = {
  onCreate: (draft: GameDraft) => Promise<string>
}

const emptyGame: GameDraft = {
  title: '',
  description: '',
  platform: '',
  genre: '',
  status: 'planned',
  rating: null,
  achievementProgress: null,
  note: '',
}

export function NewGamePage({ onCreate }: NewGamePageProps) {
  const navigate = useNavigate()
  const mounted = useIsMounted()

  async function handleSave(draft: GameDraft) {
    const id = await onCreate(draft)
    if (mounted.current) navigate(`/games/${id}`)
  }

  return (
    <section>
      <h1>Добавление игры</h1>

      <GameForm
        initialValues={emptyGame}
        onSave={handleSave}
        onCancel={() => navigate('/games')}
      />
    </section>
  )
}
