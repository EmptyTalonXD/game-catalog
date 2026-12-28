import type { RequestHandler } from 'express'
import type { SupabaseAccess } from './supabase.js'
import { HttpError } from './validation.js'

export type RequestAuth = { token: string; userId: string }

export function requireUser(access: SupabaseAccess): RequestHandler {
  return async (request, response, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(request.get('authorization') ?? '')
    if (!match) throw new HttpError(401, 'UNAUTHORIZED', 'Требуется вход в аккаунт.')

    const token = match[1]
    const { data, error } = await access.verifyUser(token)
    if (error || !data.user) {
      if (error && (error.status === 0 || (error.status ?? 0) >= 500)) {
        throw new HttpError(500, 'AUTH_UNAVAILABLE', 'Не удалось проверить сессию. Повторите запрос.')
      }
      throw new HttpError(401, 'UNAUTHORIZED', 'Сессия недействительна. Войдите снова.')
    }

    response.locals.auth = { token, userId: data.user.id } satisfies RequestAuth
    next()
  }
}
// Проверяю формат заголовка, затем вызываю getUser(token); чтения JWT payload недостаточно для доверия.
// res.locals относится только к текущему HTTP-запросу. Токены не журналирую и не возвращаю в ответе.
// Express 5 передаёт ошибку async-обработчика общему middleware ошибок.
