import { createApp } from './app.js'
import { readConfig } from './config.js'
// Подключаю приложение. В ESM-импорте указываю .js: после сборки именно такой файл запустит Node.

const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST?.trim() ?? '0.0.0.0'
const config = readConfig()
// Порт имеет локальное значение по умолчанию; обязательные настройки Supabase проверяет readConfig.
// Команды dev и start загружают backend/.env, если он существует.

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT должен быть целым числом от 1 до 65535.')
}
if (!host) throw new Error('HOST не должен быть пустым.')
// Проверяю порт при запуске, чтобы неверная настройка дала понятную причину ошибки.

const app = createApp(config)
// Передаю приложению проверенные настройки подключения и точный origin для CORS.

const server = app.listen(port, host, () => {
  console.log(`API слушает ${host}:${port}`)
})
// 0.0.0.0 принимает соединения на интерфейсах контейнера; Render направляет сюда HTTPS-запросы.
// PORT задаёт платформа; HOST можно переопределить как 127.0.0.1 для локальной работы.
// Frontend Vite продолжает работать отдельно, обычно на порту 5173.

server.on('error', (error: Error) => {
  console.error(`Не удалось запустить API: ${error.message}`)
  process.exitCode = 1
})
// Например, если порт занят, сообщаю об ошибке запуска и завершаюсь с ненулевым кодом.
