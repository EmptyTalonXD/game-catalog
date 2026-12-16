alter table public.games enable row level security;
-- Проверяем, что для таблицы игр включён RLS.

alter table public.games
  alter column owner_id set default auth.uid();
-- Если owner_id не передан, база подставит идентификатор
-- текущего пользователя, выполнившего запрос.

revoke all on table public.games from anon, authenticated;
-- Сначала отзываем прежние клиентские права.

grant select, insert, update, delete
  on table public.games to authenticated;
-- Выдаём четыре операции только вошедшим пользователям.
-- Для каждой операции доступные строки ограничиваются политикой ниже.

create policy "games select own"
on public.games for select to authenticated
using (
  (select auth.uid()) is not null
  and (select auth.uid()) = owner_id
);
-- Пользователь читает только свои игры.

create policy "games insert own"
on public.games for insert to authenticated
with check (
  (select auth.uid()) is not null
  and (select auth.uid()) = owner_id
);
-- Новая игра должна принадлежать текущему пользователю.
-- Передать идентификатор другого владельца нельзя.

create policy "games update own"
on public.games for update to authenticated
using (
  (select auth.uid()) is not null
  and (select auth.uid()) = owner_id
)
with check (
  (select auth.uid()) is not null
  and (select auth.uid()) = owner_id
);
-- USING разрешает выбрать для изменения только свою игру.
-- WITH CHECK проверяет результат: владельцем должен остаться
-- текущий пользователь.

create policy "games delete own"
on public.games for delete to authenticated
using (
  (select auth.uid()) is not null
  and (select auth.uid()) = owner_id
);
-- Пользователь удаляет только свои игры.