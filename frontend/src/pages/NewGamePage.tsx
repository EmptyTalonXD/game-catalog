import { useRef } from 'react'
import { useNavigate } from 'react-router'
import { GameForm } from '../components/GameForm'
import type { GameDraft } from '../types/game'
import { useIsMounted } from '../hooks/useIsMounted'
import { createGame, getGame, updateGame } from '../services/games'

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

export function NewGamePage({ accessToken }: { accessToken: string }) {
  const navigate = useNavigate()
  const mounted = useIsMounted()
  const savedId = useRef<string | null>(null)

  async function handleSave(draft: GameDraft) {
    // Если вставка уже прошла, а последующее чтение не удалось,
    // повторное сохранение обновляет эту же запись и не создаёт дубликат.
    const saved = savedId.current
      ? await updateGame(savedId.current, draft)
      : await createGame(draft, accessToken)
    savedId.current = saved.id
    if (!mounted.current) return

    try {
      const confirmed = await getGame(saved.id)
      if (!confirmed) throw new Error('Игра недоступна для чтения.')
    } catch {
      throw new Error(
        'Игра сохранена, но загрузить её не удалось. ' +
        'Повторите сохранение — будет обновлена та же запись.'
      )
    }

    if (mounted.current) navigate(`/games/${saved.id}`)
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
