export type ApiConfig = {
  supabaseUrl: string
  publishableKey: string
  frontendOrigin: string
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  function required(name: string): string {
    const value = env[name]?.trim()
    if (!value) throw new Error(`Не задана переменная ${name}.`)
    return value
  }
  function origin(value: string, name: string): string {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
      throw new Error(`${name} должен содержать только origin без пути.`)
    }
    return url.origin
  }
  const publishableKey = required('SUPABASE_PUBLISHABLE_KEY')
  if (!publishableKey.startsWith('sb_publishable_')) {
    throw new Error('Для backend нужен publishable key вида sb_publishable_..., без secret/service_role.')
  }
  const frontendOrigin = env.NODE_ENV === 'production'
    ? required('FRONTEND_ORIGIN')
    : env.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173'
  return {
    supabaseUrl: origin(required('SUPABASE_URL'), 'SUPABASE_URL'),
    publishableKey,
    frontendOrigin: origin(frontendOrigin, 'FRONTEND_ORIGIN'),
  }
}
// Читаю настройки при запуске; неправильное окружение должно обнаружиться до приёма запросов.
// Сообщения содержат имена переменных, без значений ключей.
// В production адрес frontend обязателен: случайный локальный CORS-default не используется.
