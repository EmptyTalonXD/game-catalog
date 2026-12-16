create table public.platforms (
  -- Создаём справочник платформ в схеме public (разделе базы данных).

  id text primary key,
  -- Текстовый код платформы, например pc или ps5.
  -- PRIMARY KEY однозначно определяет строку: повторы и NULL запрещены.

  name text not null unique,
  -- Название для показа пользователю, например PlayStation 5.
  -- NOT NULL запрещает NULL, UNIQUE запрещает повторяющиеся названия.

  constraint platforms_id_not_blank
    check (id = btrim(id) and id <> ''),
  -- CHECK проверяет условие при добавлении или изменении строки.
  -- BTRIM убирает пробелы по краям; код должен быть без таких пробелов и непустым.
  -- Имя ограничения помогает понять причину ошибки; значение не исправляется автоматически.

  constraint platforms_name_not_blank
    check (name = btrim(name) and name <> '')
  -- Название тоже должно быть непустым и без пробелов по краям.
);

create table public.games (
  -- Создаём таблицу личных игр. В ЛР 5 она остаётся пустой.
  -- Список игр сайта пока хранится отдельно в состоянии React App.

  id uuid primary key default gen_random_uuid(),
  -- Уникальный идентификатор игры типа UUID.
  -- DEFAULT создаёт UUID автоматически, если при вставке id не передан.

  owner_id uuid not null
    references auth.users(id) on delete cascade,
  -- Обязательный владелец игры. REFERENCES создаёт внешний ключ (FK).
  -- Значение должно существовать в таблице пользователей Supabase Auth.
  -- ON DELETE CASCADE удалит связанные игры при удалении владельца.
  -- Само поле owner_id не выдаёт доступ: правила владельца появятся в ЛР 6.

  platform_id text not null
    references public.platforms(id)
    on update cascade on delete restrict,
  -- Обязательная ссылка на существующий код платформы из platforms.id.
  -- Несколько игр могут ссылаться на одну платформу.
  -- ON UPDATE CASCADE обновит ссылки, если изменится код платформы.
  -- ON DELETE RESTRICT запрещает удалить платформу, пока на неё ссылаются игры.

  title text not null,
  -- Название обязательно; допустимую длину проверяем отдельным CHECK ниже.

  description text not null default '',
  -- Описание: текст. Если поле при вставке не передано, используется пустая строка.

  genre text not null,
  -- Жанр: обязательный текст. Пустую строку и пробелы запрещает CHECK ниже.

  status text not null,
  -- Обязательный статус. Список разрешённых значений задаётся ниже.

  rating numeric,
  -- Числовая оценка, в том числе дробная. Может отсутствовать (NULL).

  achievement_progress numeric,
  -- Числовой процент достижений. NULL означает «не указан», а 0 означает 0%.

  note text not null default '',
  -- Текстовая заметка; по умолчанию пустая строка.

  created_at timestamptz not null default now(),
  -- Момент создания записи. DEFAULT NOW() подставляет текущее время.
  -- TIMESTAMPTZ хранит момент времени; отображение учитывает часовой пояс сеанса.

  constraint games_title_length
    check (char_length(btrim(title)) between 3 and 100),
  -- После удаления пробелов по краям название должно содержать от 3 до 100 символов.

  constraint games_genre_not_blank
    check (btrim(genre) <> ''),
  -- Жанр не может быть пустой строкой или состоять только из пробелов.

  constraint games_status_allowed
    check (
      status in (
        'planned',
        'playing',
        'completed',
        'paused',
        'dropped'
      )
    ),
  -- Разрешены только пять статусов, используемых в форме и типе GameStatus.

  constraint games_rating_range
    check (rating is null or rating between 1 and 10),
  -- Оценка либо отсутствует (NULL), либо находится в диапазоне от 1 до 10 включительно.

  constraint games_achievement_progress_range
    check (
      achievement_progress is null
      or achievement_progress between 0 and 100
    )
  -- Достижения либо не указаны, либо находятся в диапазоне от 0 до 100 включительно.
);

alter table public.platforms enable row level security;
-- ALTER TABLE меняет настройки существующей таблицы.
-- Включаем RLS для платформ: доступ клиентских ролей к строкам требует политики.

alter table public.games enable row level security;
-- Включаем RLS для личных игр. Разрешающих клиентских политик для них пока не создаём.

revoke all on table public.platforms from anon, authenticated;
-- Отзываем все выданные права на таблицу платформ у двух клиентских ролей.
-- ANON — пользователь сайта без входа; AUTHENTICATED — пользователь, вошедший в аккаунт сайта.

revoke all on table public.games from anon, authenticated;
-- Отзываем клиентские права на таблицу игр. Доступ к личным записям пока закрыт.

grant select on table public.platforms to anon, authenticated;
-- GRANT выдаёт право на операцию; SELECT означает чтение.
-- Обеим ролям разрешаем только чтение платформ; права записи не выдаём.
-- При включённом RLS для чтения нужна ещё и разрешающая политика ниже.

create policy "platforms are publicly readable"
-- Создаём политику RLS; в кавычках её произвольное понятное название.
on public.platforms
-- Эта политика относится только к таблице платформ.
for select
-- Она разрешает только операцию чтения, а не добавление, изменение или удаление.
to anon, authenticated
-- Политика применяется к обеим клиентским ролям.
using (true);
-- Каждая строка справочника проходит условие TRUE: все платформы доступны для чтения.
-- Для клиента одновременно должны разрешить операцию обычные права и политика RLS.
-- Итог: клиент читает platforms, но не меняет её; таблица games остаётся закрытой.
