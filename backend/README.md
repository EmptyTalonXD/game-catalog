# Node API каталога игр

Я размещаю backend отдельным Web Service на Render.
Публичная проверка: https://game-catalog-hw9i.onrender.com/api/health.
Интерфейс: https://game-catalog-web.onrender.com.

## Локальный запуск

Из этой папки выполняю:

```powershell
npm.cmd ci --include=dev
npm.cmd run build
npm.cmd start
```

Для разработки использую npm.cmd run dev; для проверок — npm.cmd run typecheck
и npm.cmd test. Локальный .env готовлю по .env.example, без помещения в Git.
Нужны SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY и FRONTEND_ORIGIN;
HOST и PORT управляют адресом прослушивания. В production FRONTEND_ORIGIN обязателен.
На Render PORT предоставляет платформа, HOST=0.0.0.0, Node 24.21.0.

## Маршруты и доступ

- GET /api/health публичный, возвращает только status ok.
- POST /api/games создаёт игру с владельцем из проверенного user.id.
- GET /api/summary загружает все разрешённые игры по status/platformId и считает сводку.

Для двух предметных маршрутов нужен Bearer access token текущей сессии.
requireUser проверяет его через Supabase Auth getUser, а фабрика создаёт отдельный
клиент данных запроса через accessToken. Publishable key и JWT сохраняют действие
RLS; secret/service_role не используются. Входные поля проверяются во время выполнения.
Расчёт total/completed/averageRating вынесен в чистую функцию summary.ts.

Контракт и ошибки: [docs/api.md](../docs/api.md).
Настройки Render, CORS и Auth: [docs/deployment.md](../docs/deployment.md).
