# Интерфейс «Каталога игр»

Описание проекта и команды запуска находятся
в [общем README](../README.md).

Публичный сайт: https://game-catalog-web.onrender.com.
Я размещаю frontend как Static Site: сборка npm ci --include=dev && npm run build,
каталог публикации dist, Node 24.21.0. Vite preview использую только локально.

В настройках сборки Render задаю VITE_SUPABASE_URL,
VITE_SUPABASE_PUBLISHABLE_KEY и VITE_API_BASE_URL. Публичный API:
https://game-catalog-hw9i.onrender.com, без /api в конце базового URL.
Значения VITE_ входят в JavaScript при сборке; после их изменения пересобираю сайт.

Для прямых URL React Router настроил Rewrite /* → /index.html.
Создание игры и сводка идут через Node с текущим токеном Session;
остальной CRUD и справочник обращаются к Supabase под RLS.
Проверил публичную версию с телефона при остановленных локальных серверах.

Полная инструкция: [docs/deployment.md](../docs/deployment.md).
