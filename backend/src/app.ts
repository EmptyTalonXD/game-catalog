import express from 'express'
import type { ErrorRequestHandler } from 'express'
import cors from 'cors'
import { calculateGameSummary } from './summary.js'
import { HttpError, parseCreateGame, parseSummaryFilters } from './validation.js'
import type { ApiConfig } from './config.js'
import { createSupabaseAccess } from './supabase.js'
import { requireUser } from './auth.js'
import type { RequestAuth } from './auth.js'
import { insertGame, loadSummaryGames } from './games.js'
// Express помогает описать HTTP-маршруты, cors добавляет заголовки для браузера.

export function createApp(config: ApiConfig, access = createSupabaseAccess(config)) {
  const app = express()
  // Создаю серверное приложение. Порт оно начнёт слушать в index.ts.
  // Отдельная функция позволит проверять маршруты на свободном порту в тестах.

  app.use(cors({
    origin: config.frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }))
  // Указываю, с какого адреса frontend браузеру разрешено читать ответ API.
  // CORS не подтверждает личность отправителя и не заменяет авторизацию.

  app.use(express.json({ limit: '100kb' }))
  // Middleware выполняется до маршрутов: разбирает JSON-тело и ограничивает его размер.
  // Проверка структуры полей выполняется отдельно, после разбора JSON.

  app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' })
  })
  // На GET /api/health возвращаю код 200 и JSON: сервер доступен и обработал запрос.
  // Этот маршрут не обращается к базе и не раскрывает переменные окружения.

  const authenticate = requireUser(access)

  app.post('/api/games', authenticate, async (request, response) => {
    const input = parseCreateGame(request.body)
    const { token, userId } = response.locals.auth as RequestAuth
    const data = await insertGame(access.createUserClient(token), input, userId)
    response.status(201).json({ data })
    // Создание проходит React → Node → Supabase; владелец взят из проверенной сессии.
  })

  app.get('/api/summary', authenticate, async (request, response) => {
    const filters = parseSummaryFilters(request.query)
    const { token } = response.locals.auth as RequestAuth
    const items = await loadSummaryGames(access.createUserClient(token), filters)
    response.status(200).json({ data: calculateGameSummary(items) })
    // Сам загружаю разрешённые строки по фильтрам и вызываю чистую функцию расчёта ЛР 8.
  })

  app.use((_request, response) => {
    response.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Маршрут не найден.' },
    })
  })
  // Неизвестный путь или неподдерживаемый метод получает JSON 404 после известных маршрутов.

  app.use(handleApiError)
  // Общий обработчик ошибок ставлю последним, чтобы он принимал ошибки предыдущих шагов.

  return app
  // Возвращаю настроенное приложение для запуска из index.ts или проверки в тестах.
}

export const handleApiError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }
  // Если ответ уже начат, передаю ошибку дальше: второй JSON-ответ отправлять нельзя.

  if (error instanceof HttpError) {
    response.status(error.status).json({
      error: { code: error.code, message: error.message },
    })
    return
  }
  // Ожидаемые ошибки проверки данных и неизвестного вида сводки имеют заданные коды и сообщения.

  const errorType = typeof error === 'object' && error !== null && 'type' in error
    ? error.type
    : undefined
  // Ошибки express.json возникают до обработчика маршрута; различаю их по служебному type.

  if (errorType === 'entity.parse.failed') {
    response.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Некорректный JSON в теле запроса.' },
    })
    return
  }

  if (errorType === 'entity.too.large') {
    response.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Размер тела запроса превышает 100 КБ.' },
    })
    return
  }
  // Ошибка синтаксиса JSON — 400; превышение лимита тела — 413. Формат ответа одинаковый.

  console.error('Непредвиденная ошибка API:', error instanceof Error ? error.name : 'UnknownError')
  response.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Ошибка сервера.' },
  })
  // Подробности запроса, пути, окружение и stack trace клиенту не возвращаю.
}
// У error handler четыре аргумента: по этой сигнатуре Express отличает его от обычного middleware.
