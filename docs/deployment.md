# Публикация на Render — ЛР 10

Статус: подготовил код и инструкции; публичные сервисы ещё не опубликованы.
Завершённая локальная ЛР 9 доступна по тегу lab9-complete.

## Адреса

- Репозиторий: https://github.com/EmptyTalonXD/game-catalog
- Frontend: запишу фактический HTTPS URL после создания Static Site.
- API: запишу фактический HTTPS URL после создания Web Service.
- Health: базовый URL API + /api/health.
- Итоговый commit/tag ЛР 10: запишу после публичных проверок.

Supabase использую из прежних работ. Базу Render Postgres не создаю.

## Подготовка

Для каждого пакета проверяю npm ci, сборку, тесты; для frontend также lint,
для backend — typecheck. Проверяю собранный Node и preview React локально.
vite preview предназначен для этой локальной проверки, а не для размещения сайта.

Для сервисов задаю NODE_VERSION=24.21.0: это версия локальной разработки,
также сохранённая в .node-version. Диапазон engines ограничен Node 24.

## Web Service — backend

В Render выбираю New → Web Service, подключаю GitHub-репозиторий и ветку main.

| Поле | Значение |
|---|---|
| Root Directory | backend |
| Runtime / Language | Node |
| Build Command | npm ci --include=dev && npm run build |
| Start Command | npm start |
| Instance Type | Free |
| Health Check Path | /api/health |

include=dev обеспечивает наличие TypeScript для сборки; npm start запускает
node dist/index.js, без tsx. Внешние запросы принимает HOST=0.0.0.0.

Переменные задаю в настройках Render, без публикации .env:

| Имя | Назначение |
|---|---|
| NODE_VERSION | 24.21.0 |
| HOST | 0.0.0.0 |
| NODE_ENV | production |
| SUPABASE_URL | URL того же проекта Supabase, что во frontend |
| SUPABASE_PUBLISHABLE_KEY | Публичный publishable key того же проекта |
| FRONTEND_ORIGIN | Точный HTTPS origin опубликованного frontend без пути |
| PORT | Предоставляет Render; вручную 3000 не фиксирую |

Если frontend ещё не создан, для первого запуска health временно задаю
FRONTEND_ORIGIN=https://example.invalid. Это заведомый placeholder, а не адрес сайта.
После создания Static Site обязательно заменяю на его реальный origin и сохраняю
с перезапуском/deploy. До замены браузерный сценарий между сервисами не проверяю.

После deploy открываю публичный /api/health: ожидаю 200 и только {"status":"ok"}.
Без Authorization оба предметных маршрута должны возвращать 401.

## Static Site — frontend

После получения адреса API выбираю New → Static Site и тот же репозиторий, main.

| Поле | Значение |
|---|---|
| Root Directory | frontend |
| Build Command | npm ci --include=dev && npm run build |
| Publish Directory | dist |

На этапе сборки задаю NODE_VERSION=24.21.0 и три публичные переменные:

- VITE_SUPABASE_URL — URL прежнего проекта.
- VITE_SUPABASE_PUBLISHABLE_KEY — его publishable key.
- VITE_API_BASE_URL — фактический HTTPS origin API, без /api.

После изменения VITE_ выполняю новую сборку: значения входят в JavaScript
при build, а не подставляются при открытии страницы.

В Redirects/Rewrites добавляю правило:

| Source | Destination | Action |
|---|---|---|
| /* | /index.html | Rewrite |

Так прямой URL /games/<id> и F5 получают index.html, затем React Router открывает
нужную страницу. Redirect вместо Rewrite здесь не использую.

Полученный origin сайта указываю в FRONTEND_ORIGIN backend и повторяю deploy API.
CORS разрешает GET/POST и заголовки Authorization/Content-Type; OPTIONS обрабатывает
cors middleware. PATCH/DELETE не нужны Node API: изменение и удаление идут в Supabase.
Проверка пользователя через requireUser и политики RLS продолжают действовать.

## Supabase и Auth

Использую миграции 20261208220722_initial_schema.sql,
20261216103208_games_owner_policies.sql и 20261221220245_games_platform_filters.sql
в порядке имён, затем справочник supabase/seed.sql. В уже подготовленном проекте
повторно CREATE TABLE и CREATE POLICY не выполняю; сверяю действующие ограничения.
Личные игры и пользователей из другого окружения вручную не импортирую.

В Authentication → URL Configuration устанавливаю Site URL на фактический HTTPS
origin сайта. Форма регистрации передаёт emailRedirectTo=window.location.origin,
поэтому этот origin добавляю в Redirect URLs. Локальные 5173 и 4173 сохраняю для
разработки. Подтверждение email оставляю включённым.

Проверяю регистрацию нового аккаунта: письмо должно возвращать на публичный сайт.

## Итоговые проверки

Эти проверки ещё не выполнены; отмечу фактические результаты после публикации.

1. В чистом сеансе открываю публичный сайт и регистрирую новый аккаунт.
2. Создаю игру: Network показывает HTTPS POST к Node /api/games и 201.
3. Проверяю F5, прямую ссылку карточки, изменение платформы и оценки.
4. Проверяю оба фильтра, сброс и HTTPS GET /api/summary с 200.
5. Под вторым аккаунтом проверяю отдельную коллекцию и недоступность чужой карточки.
6. Проверяю ошибки 401/400 и сохранение черновика, удаление и выход.
7. Останавливаю локальные процессы и повторяю основной путь с телефона/другого ПК.
8. Записываю реальные URL и итоговый commit/tag; после последнего push жду deploy
   и повторяю короткий публичный сценарий.

## Ограничения и диагностика

Бесплатный Web Service засыпает после 15 минут без запросов; запуск по новому
запросу может занять около минуты. Перед защитой открываю /api/health и дожидаюсь
ответа. Клиент ожидает API до 90 секунд, затем предлагает повторить запрос.

502: проверяю build/start, dist, PORT и HOST=0.0.0.0.
404 после F5 карточки: проверяю Rewrite /* → /index.html.
CORS: сверяю точный origin frontend, Authorization/Content-Type и preflight.
Переход на localhost после письма: проверяю Site URL и Redirect URLs Supabase.
Запрос к localhost из публичной страницы: исправляю VITE_API_BASE_URL и пересобираю.
Ключи secret/service_role, пароли и JWT не помещаю в исходники, VITE_, Git или логи.
Publishable key в клиентской сборке ожидаем; доступ ограничивают RLS и проверенный JWT.
