-- La demo ya no termina el 31 de diciembre de 2026 (ADR 0026): cada restablecimiento llena
-- los 30 días siguientes de todos los salones demo, así que la agenda nunca se queda vacía.
-- app.demo_seed_december() sigue añadiendo diciembre; esta función rellena lo que falte con
-- una ventana móvil y la restricción de exclusión salta los huecos ya ocupados (RF-22).
create or replace function app.demo_history_seed()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_names text[] := array[
    'Marta Soler', 'Javi Ruiz', 'Lucía Pérez', 'Óscar Gil', 'Pere Vidal', 'Carla Mas',
    'Laia Font', 'Sara Ortega', 'Biel Ferrer', 'Aina Sastre', 'Toni Vicens', 'Maria Alcover',
    'Nico Bauzà', 'Irene Roca', 'Hugo Prats', 'Clara Serra'
  ];
  v_today date;
  r record;
begin
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;

  v_today := (pg_catalog.now() at time zone 'Europe/Madrid')::date;

  insert into public.clients (salon_id, name, phone, locale)
  select s.id,
         v_names[(((pg_catalog.right(s.id::text, 2))::integer % 16) + k) % 16 + 1],
         pg_catalog.format('+34600%s', pg_catalog.lpad((((pg_catalog.right(s.id::text, 2))::integer) * 100 + k)::text, 6, '0')),
         s.default_locale
  from public.salons s
  cross join pg_catalog.generate_series(1, 8) k
  where app.is_demo_salon(s.id) and s.slug like 'demo-manacor-%';

  -- Historial de tres meses en los 12 primeros salones del listado, con ocupación del 50 % al 70 %.
  for r in
    select s.id,
           50 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 21) as density
    from public.salons s
    where app.is_demo_salon(s.id)
    order by app.search_fold(app.salon_city(s.address)) nulls last, s.name, s.slug
    limit 12
  loop
    perform app.demo_fill_appointments(r.id, v_today - 90, v_today - 1, r.density);
  end loop;

  -- Próximos 30 días en todos los salones demo (antes: solo Manacor y hasta el 31-12-2026).
  for r in
    select s.id,
           50 + (pg_catalog.abs(pg_catalog.hashtext(s.id::text)) % 21) as density
    from public.salons s
    where app.is_demo_salon(s.id)
  loop
    perform app.demo_fill_appointments(r.id, v_today, v_today + 30, r.density);
  end loop;
end;
$$;

comment on function app.demo_history_seed() is
  'Añade a la demo tres meses de historial en los 12 primeros salones del listado y, en todos los salones demo, citas para los 30 días siguientes. Solo con el modo prueba.';
