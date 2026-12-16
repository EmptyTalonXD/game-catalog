import type { Game, GameDraft } from '../types/game'
import { getSupabase } from '../lib/supabase'

type GameRow = {
  id: string
  owner_id: string
  platform_id: string
  title: string
  description: string
  genre: string
  status: Game['status']
  rating: number | null
  achievement_progress: number | null
  note: string
  created_at: string
}

const gameColumns =
  'id, owner_id, platform_id, title, description, genre, status, ' +
  'rating, achievement_progress, note, created_at'

function fromRow(row: GameRow): Game {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    platform: row.platform_id,
    genre: row.genre,
    status: row.status,
    rating: row.rating,
    achievementProgress: row.achievement_progress,
    note: row.note,
  }
}

function toWrite(draft: GameDraft) {
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    platform_id: draft.platform.trim(),
    genre: draft.genre.trim(),
    status: draft.status,
    rating: draft.rating,
    achievement_progress: draft.achievementProgress,
    note: draft.note.trim(),
  }
}

export async function getGames(
  signal?: AbortSignal
): Promise<Game[]> {
  let query = getSupabase()
    .from('games')
    .select(gameColumns)
    .order('created_at', { ascending: false })

  if (signal) {
    query = query.abortSignal(signal)
  }

  const { data, error } = await query
    .overrideTypes<GameRow[], { merge: false }>()

  if (signal?.aborted) {
    throw new DOMException('Запрос отменён', 'AbortError')
  }

  if (error) {
    throw new Error(`Не удалось загрузить игры: ${error.message}`)
  }

  return data.map(fromRow)
}

export async function createGame(
  draft: GameDraft
): Promise<Game> {
  const { data, error } = await getSupabase()
    .from('games')
    .insert(toWrite(draft))
    .select(gameColumns)
    .single()
    .overrideTypes<GameRow, { merge: false }>()

  if (error) {
    throw new Error(`Не удалось создать игру: ${error.message}`)
  }

  return fromRow(data)
}

export async function updateGame(
  id: string,
  draft: GameDraft
): Promise<Game> {
  const { data, error } = await getSupabase()
    .from('games')
    .update(toWrite(draft))
    .eq('id', id)
    .select(gameColumns)
    .maybeSingle()
    .overrideTypes<GameRow | null, { merge: false }>()

  if (error) {
    throw new Error(`Не удалось изменить игру: ${error.message}`)
  }

  if (!data) {
    throw new Error('Игра не найдена или недоступна.')
  }

  return fromRow(data)
}

export async function deleteGame(id: string): Promise<void> {
  const { data, error } = await getSupabase()
    .from('games')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle()

  if (error) {
    throw new Error(`Не удалось удалить игру: ${error.message}`)
  }

  if (!data) {
    throw new Error('Игра не найдена или недоступна.')
  }
}