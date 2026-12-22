import type { Game, GameDraft } from '../types/game'
import { getSupabase } from '../lib/supabase'

export type GameFilters = {
  status: 'all' | Game['status']
  platformId: string
}

export const emptyGameFilters: GameFilters = {
  status: 'all',
  platformId: 'all',
}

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
  platforms: { id: string; name: string } | null
}

const gameColumns =
  'id, owner_id, platform_id, title, description, genre, status, ' +
  'rating, achievement_progress, note, created_at, platforms(id, name)'

function fromRow(row: GameRow): Game {
  const platform = row.platforms

  if (
    !platform ||
    Array.isArray(platform) ||
    platform.id !== row.platform_id ||
    typeof platform.name !== 'string' ||
    platform.name.trim() === ''
  ) {
    throw new Error('Не удалось загрузить платформу игры. Повторите попытку.')
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    platform: row.platform_id,
    platformName: platform.name,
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
  filters: GameFilters,
  signal?: AbortSignal
): Promise<Game[]> {
  let query = getSupabase()
    .from('games')
    .select(gameColumns)
    .order('created_at', { ascending: false })

  if (filters.status !== 'all') {
    query = query.eq('status', filters.status)
  }

  const platformId = filters.platformId.trim()
  if (platformId && platformId !== 'all') {
    query = query.eq('platform_id', platformId)
  }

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

export async function getGame(
  id: string,
  signal?: AbortSignal
): Promise<Game | null> {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!uuid.test(id)) return null

  let query = getSupabase()
    .from('games')
    .select(gameColumns)
    .eq('id', id)

  if (signal) query = query.abortSignal(signal)

  const { data, error } = await query
    .maybeSingle()
    .overrideTypes<GameRow | null, { merge: false }>()

  if (signal?.aborted) {
    throw new DOMException('Запрос отменён', 'AbortError')
  }

  if (error) {
    throw new Error(`Не удалось загрузить игру: ${error.message}`)
  }

  return data ? fromRow(data) : null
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
