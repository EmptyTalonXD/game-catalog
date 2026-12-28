import { createApp } from './app.js'
// Подключаю приложение. В ESM-импорте указываю .js: после сборки именно такой файл запустит Node.

const port = Number(process.env.PORT ?? 3000)
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173'
// Читаю настройки процесса. Если переменная не задана, ?? выбирает локальное значение.
// Команды dev и start загружают backend/.env, если он существует.

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT должен быть целым числом от 1 до 65535.')
}
// Проверяю порт при запуске, чтобы неверная настройка дала понятную причину ошибки.

const app = createApp(frontendOrigin)
// Передаю приложению адрес frontend, который будет использован в настройке CORS.

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`API: http://localhost:${port}`)
})
// Запускаю отдельный процесс API на локальном адресе компьютера.
// Frontend Vite продолжает работать отдельно, обычно на порту 5173.

server.on('error', (error: Error) => {
  console.error(`Не удалось запустить API: ${error.message}`)
  process.exitCode = 1
})
// Например, если порт занят, сообщаю об ошибке запуска и завершаюсь с ненулевым кодом.
