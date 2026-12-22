
do $$
declare
  target_platform text;
  failed_constraint text;
begin
  select platform_id into target_platform
  from public.games
  order by created_at, id
  limit 1;

  if target_platform is null then
    raise exception 'Для проверки нужна хотя бы одна сохранённая игра.';
  end if;

  begin
    delete from public.platforms where id = target_platform;
    raise exception 'Проверка не пройдена: удаление разрешено. Изменения отменены.';
  exception when foreign_key_violation then
    get stacked diagnostics failed_constraint = constraint_name;
    if failed_constraint is distinct from 'games_platform_id_fkey' then
      raise;
    end if;
  end;
end;
$$;

select 'Проверка пройдена: games_platform_id_fkey (23503) запрещает удаление используемой платформы. Данные сохранены.' as result;
