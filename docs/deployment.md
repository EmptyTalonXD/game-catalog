# Публикация на Render — ЛР 10

Статус: техническая часть ЛР 10 завершена. Backend и frontend опубликованы по HTTPS;
CORS, SPA Rewrite, регистрация с письмом, CRUD, фильтры, сводка и два аккаунта
проверены на публичном сайте, в том числе с телефона без локальных процессов.
Завершённая локальная ЛР 9 доступна по тегу lab9-complete.

## Адреса

- Репозиторий: https://github.com/EmptyTalonXD/game-catalog
- Frontend: https://game-catalog-web.onrender.com
- API: https://game-catalog-hw9i.onrender.com
- Health: https://game-catalog-hw9i.onrender.com/api/health
- Итоговая версия ЛР 10: tag lab10-complete.

Supabase использую из прежних работ. Базу Render Postgres не создаю.

## Подтверждённый первый deploy backend

Render собрал коммит 8b9b4f1 и показал Deploy succeeded / Live.
Используется Node 24.21.0; выполнены npm ci --include=dev, сборка TypeScript и npm start.
Сервер слушает 0.0.0.0:10000. Отсутствие локального .env ожидаемо: настройки заданы в Render.
Внешними HTTP-запросами проверил health: 200 и {"status":"ok"}; GET /api/summary
и POST /api/games без токена вернули 401 UNAUTHORIZED.
При первом запуске FRONTEND_ORIGIN был временным; затем заменил его на
https://game-catalog-web.onrender.com и дождался Live backend.

## Первый deploy frontend

Static Site game-catalog-web собран из коммита 8b9b4f1 и получил статус Live.
Публичный адрес: https://game-catalog-web.onrender.com.
В сборке заданы NODE_VERSION и три VITE-переменные с прежним Supabase-проектом
и опубликованным API. Следующие настройки: FRONTEND_ORIGIN backend на этот
origin, Rewrite /* → /index.html и публичные Site URL/Redirect URLs Supabase.
Проверил публичные ответы: главная и JS-файл возвращают 200, в JS присутствует
адрес https://game-catalog-hw9i.onrender.com. До завершающей настройки прямой
/games возвращает 404, а preflight API разрешает https://example.invalid.
Это фиксирует исходное состояние перед изменением Rewrite и CORS.

## Проверка окончательных CORS и Rewrite

После сохранения FRONTEND_ORIGIN и перезапуска backend проверил preflight:
204, Access-Control-Allow-Origin точно https://game-catalog-web.onrender.com,
Authorization и Content-Type разрешены. GET сводки и POST создания без токена,
а также GET с неверным токеном вернули 401 и корректные CORS-заголовки.

Прямые /games, /auth, карточка и /edit вернули 200 и тот же HTML входа React,
что главная страница: Rewrite работает. Это подтверждает загрузку оболочки SPA;
права на данные проверил отдельно с настоящими сессиями.
В Supabase сохранил публичные Site URL и Redirect URLs; реальное письмо и вход
проверил регистрацией нового аккаунта.

## Подтверждённый публичный сценарий нового аккаунта

При остановленных локальных серверах в чистом сеансе зарегистрировал новый
аккаунт. Ссылка из письма вернула на публичный сайт. Создал
«ЛР 10 — публичная проверка»: HTTPS POST к Node дал 201, после F5 игра сохранилась.
Статус completed, оценка 10 и достижения 0% сохранились. HTTPS GET сводки дал
200 и total=1, completed=1, averageRating=10. Игру оставил для проверки с телефона
и недоступности из другого аккаунта. Этот этап подтверждён вручную через браузер.

## Подтверждённая проверка телефона и второго аккаунта

При остановленных локальных процессах открыл публичную версию с телефона.
В новом аккаунте сводки совпали: исходная 1/1/10, после создания временной игры
2/1/8, после изменения платформы и оценки 2/1/9. Оба фильтра, пустой набор и сброс
работают; после удаления временной игры и обновления вернулось 1/1/10.

Под другим аккаунтом проверил свою коллекцию и сводку, недоступность чужой
карточки и отсутствие его новой игры в первом аккаунте. Временные игры удалил.
После выхода личная карточка переводит на вход. Эти результаты подтверждены
вручную на телефоне; HTTP-проверки CORS и Rewrite выполнены отдельно.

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

Публичные пользовательские проверки пройдены; сохраняю последовательность для повторения.

1. В чистом сеансе открываю публичный сайт и регистрирую новый аккаунт.
2. Создаю игру: Network показывает HTTPS POST к Node /api/games и 201.
3. Проверяю F5, прямую ссылку карточки, изменение платформы и оценки.
4. Проверяю оба фильтра, сброс и HTTPS GET /api/summary с 200.
5. Под вторым аккаунтом проверяю отдельную коллекцию и недоступность чужой карточки.
6. Проверяю отказы API и поведение формы при ошибке, удаление и выход.
7. Останавливаю локальные процессы и повторяю основной путь с телефона/другого ПК.
8. Записываю реальные URL и итоговый tag; после последнего push проверяю Live
   обоих сервисов и короткие публичные HTTP-запросы.

Подтверждённые ошибки опубликованного API: 401 без токена и с неверным токеном.
Отрицательные проверки полей, FK и подмены владельца прошли в ЛР 9;
единый клиент API и обработка ошибок дополнительно покрыты автоматическими тестами.
Все 17 backend и 14 frontend тестов прошли перед публикацией.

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
