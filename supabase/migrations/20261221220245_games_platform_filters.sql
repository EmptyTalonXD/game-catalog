-- ЛР 7. Закрепляю связь игры с платформой и добавляю индексы для отбора.
-- Предыдущие миграции оставляю без изменений.

begin;
-- Объединяю изменения в транзакцию: они применяются целиком.

alter table public.games
  drop constraint if exists games_platform_id_fkey;

alter table public.games
  add constraint games_platform_id_fkey
  foreign key (platform_id) references public.platforms(id)
  on update cascade on delete restrict;
-- Игра ссылается только на существующую платформу.
-- При изменении кода платформы обновляются ссылки на неё.
-- Пока платформу используют игры, удалить её нельзя.

create index if not exists games_owner_status_idx
  on public.games (owner_id, status);
-- Индекс поддерживает отбор собственных игр, в том числе по статусу.

create index if not exists games_platform_id_idx
  on public.games (platform_id);
-- Индекс поддерживает отбор по платформе и поиск ссылающихся на неё игр.

commit;
-- Сохраняю настройки связи и оба индекса.
