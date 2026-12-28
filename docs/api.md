# Контракт API ЛР 8

Я запускаю backend отдельно от frontend. Локальный базовый адрес по умолчанию:
http://localhost:3000. Порт задаю через PORT, origin интерфейса — через FRONTEND_ORIGIN.

В ЛР 8 передаю в API уже загруженный набор игр. Сервер проверяет структуру
и считает показатели; он не обращается к Supabase и не сохраняет переданные записи.
Авторизацию пользователя этот API пока не выполняет. CORS регулирует чтение ответа
браузером и не подтверждает отправителя. В теле нужны только status и rating;
owner_id, названия игр, email и токены не отправляю.

## Проверка доступности

Метод и путь: GET /api/health. Тело не требуется.

Успех: HTTP 200.

```json
{ "status": "ok" }
```

Этот ответ подтверждает работу API, но не проверяет соединение с Supabase.

## Сводка игр

Метод и путь: POST /api/summary/games.
Заголовок: Content-Type: application/json.

Пример тела:

```json
{
  "items": [
    { "status": "completed", "rating": 8 },
    { "status": "playing", "rating": null },
    { "status": "planned", "rating": 10 }
  ]
}
```

Успех: HTTP 200.

```json
{
  "data": {
    "total": 3,
    "completed": 1,
    "averageRating": 9
  }
}
```

Правила входа:

- Тело — объект, содержащий только items.
- items — массив от 0 до 500 элементов; лишние элементы не обрезаются молча.
- Каждый элемент — объект только с обязательными status и rating.
- status: planned, playing, completed, paused или dropped.
- rating: конечное число от 1 до 10 включительно, в том числе дробное, либо null.
- Общий лимит JSON-тела — 100kb (102400 байт).

Правила расчёта:

- total — количество переданных игр.
- completed — количество записей со статусом completed.
- averageRating — среднее по всем указанным оценкам независимо от статуса.
  null исключается из суммы и количества оценённых игр. Среднее округляется
  до двух знаков после запятой; если оценок нет, возвращаю null.
- Пустой массив даёт total: 0, completed: 0, averageRating: null.
- Расчёт не меняет исходный массив и не зависит от текущей даты.

Сводка относится именно к присланному набору, а не ко всем строкам Supabase.
POST /api/summary/:kind — учебный маршрут ЛР 8. В ЛР 9 он будет заменён
сводкой по данным БД, получаемым сервером с проверкой пользователя.

## Ошибки

Общий формат ответа:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Элемент 1: оценка должна быть числом от 1 до 10 либо null."
  }
}
```

| HTTP | code | Причина |
|---|---|---|
| 400 | VALIDATION_ERROR | Некорректный JSON, структура или поля |
| 404 | NOT_FOUND | Неизвестные kind, путь или неподдерживаемый метод |
| 413 | PAYLOAD_TOO_LARGE | Тело превышает 100kb |
| 500 | INTERNAL_ERROR | Непредвиденная ошибка сервера |

При 500 message содержит только «Ошибка сервера.». Stack trace, пути,
переменные окружения и входные записи в ответ не включаются.
GET /api/summary/games не выполняет расчёт и возвращает JSON 404:
для сводки нужен POST с телом. Неизвестный kind проверяется в маршруте;
ошибка синтаксиса JSON может быть обнаружена раньше, в express.json.

## Воспроизведение проверок

Из backend выполняю:

```powershell
npm.cmd run typecheck
npm.cmd test
```

test сначала собирает TypeScript, затем запускает summary.test.js и app.test.js
встроенным node:test. Проверки HTTP сами используют свободные локальные порты
и закрывают серверы; постоянно работающий dev-сервер для этих тестов не нужен.

Для ручной проверки запускаю npm.cmd run dev в одном терминале,
а в другом отправляю пример:

```powershell
$body = @{
  items = @(
    @{ status = 'completed'; rating = 8 }
    @{ status = 'playing'; rating = $null }
    @{ status = 'planned'; rating = 10 }
  )
} | ConvertTo-Json -Depth 4

Invoke-RestMethod -Uri 'http://localhost:3000/api/summary/games' -Method Post -ContentType 'application/json' -Body $body | ConvertTo-Json -Depth 4
```

Для ручной проверки 400 отправляю неверную оценку:

```powershell
try {
  Invoke-RestMethod -Uri 'http://localhost:3000/api/summary/games' -Method Post -ContentType 'application/json' -Body '{"items":[{"status":"playing","rating":11}]}'
} catch {
  $_.Exception.Response.StatusCode
  $_.ErrorDetails.Message
}
```

Для 404 открываю http://localhost:3000/missing или отправляю корректное тело
на POST /api/summary/tasks. Ожидаю error.code: NOT_FOUND.

## Вызов из React

Базовый адрес беру из frontend/.env.local: VITE_API_BASE_URL=http://localhost:3000.
Он должен содержать origin API без пути, параметров и фрагмента. После изменения
настройки перезапускаю Vite; для preview повторяю сборку.

Сервис frontend/src/services/summary.ts отправляет POST с Content-Type: application/json
и credentials: omit, преобразуя открытый список в массив только status и rating.
Он проверяет response.ok и форму JSON-ответа, передаёт понятное сообщение ошибки
панели и поддерживает отмену. Ожидание ограничено 10 секундами.

На странице «Мои игры» нажимаю «Рассчитать» в блоке «Сводка текущего списка».
Показатели относятся к текущему списку с применёнными фильтрами. При новой загрузке
списка панель удаляется вместе с прежним результатом. Пустой список тоже можно
передать на расчёт: API вернёт 0 / 0 / null.

Для разработки frontend использует http://localhost:5173, что совпадает с origin
backend по умолчанию. При preview на http://localhost:4173 задаю FRONTEND_ORIGIN
с этим адресом и перезапускаю backend. CORS не заменяет проверку личности;
сводка ЛР 8 остаётся расчётом переданного набора.
