insert into public.platforms (id, name)
values
  ('pc', 'PC'),
  ('ps4', 'PlayStation 4'),
  ('ps5', 'PlayStation 5'),
  ('xbox-series', 'Xbox Series X/S'),
  ('switch', 'Nintendo Switch')
on conflict (id) do update
set name = excluded.name;