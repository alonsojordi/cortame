-- Listado público de peluquerías y demo de diciembre (ADR 0026, RF-3D).
-- - Solo salen los salones que lo han activado (y los de la demo en modo prueba), con su población.
-- - Solo el servidor (service_role) puede pedir el listado; anon y authenticated, no.
-- - La demo trae peluquerías de Mallorca y Barcelona y citas de todo diciembre de 2026, sin
--   solapes, y se niega a ejecutarse sin el modo prueba.
begin;

select plan(35);

-- Población de una dirección
select is(app.salon_city('Carrer del Born 12, 07012 Palma'), 'Palma', 'quita el código postal');
select is(app.salon_city('Plaça Major 3, Lleida'), 'Lleida', 'sin código postal también');
select is(app.salon_city('Calle Mayor 3'), null, 'sin coma no hay población');
select is(app.salon_city(null), null, 'sin dirección no hay población');
select is(app.salon_city('Calle X 1, 08001'), null, 'solo el código postal no es una población');

-- Permisos
select ok(
  not has_function_privilege('anon', 'public.list_salons(text, boolean)', 'execute'),
  'anon no puede pedir el listado por la API'
);
select ok(
  not has_function_privilege('authenticated', 'public.list_salons(text, boolean)', 'execute'),
  'authenticated no puede pedir el listado por la API'
);
select ok(
  not has_function_privilege('anon', 'public.list_salon_cities(boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.list_salon_cities(boolean)', 'execute'),
  'anon y authenticated no piden las poblaciones por la API'
);
select ok(
  has_function_privilege('service_role', 'public.list_salons(text, boolean)', 'execute')
  and has_function_privilege('service_role', 'public.list_salon_cities(boolean)', 'execute'),
  'el servidor de la web sí puede'
);
select ok(
  (select bool_and(p.prosecdef and 'search_path=""' = any (p.proconfig)) from pg_catalog.pg_proc p
   where p.oid in ('public.list_salons(text, boolean)'::regprocedure,
                   'public.list_salon_cities(boolean)'::regprocedure,
                   'app.demo_seed_december()'::regprocedure,
                   'app.demo_refresh()'::regprocedure,
                   'app.demo_history_seed()'::regprocedure,
                   'app.demo_fill_appointments(uuid,date,date,integer)'::regprocedure)),
  'las funciones nuevas son security definer con search_path vacío'
);

select ok(
  not has_function_privilege('anon', 'app.demo_seed_december()', 'execute')
  and not has_function_privilege('authenticated', 'app.demo_seed_december()', 'execute')
  and not has_function_privilege('service_role', 'app.demo_seed_december()', 'execute'),
  'nadie por la API puede ejecutar la demo de diciembre'
);
select ok(
  not has_function_privilege('anon', 'app.demo_refresh()', 'execute')
  and not has_function_privilege('authenticated', 'app.demo_refresh()', 'execute')
  and not has_function_privilege('service_role', 'app.demo_refresh()', 'execute'),
  'nadie por la API puede restablecer la demo'
);

-- Datos: dos visibles (Lleida y Palma), uno oculto en Lleida.
insert into public.salons (id, name, slug, address, listed)
values
  ('a1000000-0000-4000-8000-0000000000e1', 'Peluquería Lleidatana', 'dir-lleidatana', 'Plaça Major 3, 25001 Lleida', true),
  ('a1000000-0000-4000-8000-0000000000e2', 'Barbería Palmesana', 'dir-palmesana', 'Carrer del Sol 1, 07001 Palma', true),
  ('a1000000-0000-4000-8000-0000000000e3', 'Barbería Escondida', 'dir-escondida', 'Carrer Fals 9, 25002 Lleida', false);

update app.environment set test_mode = false;

select is(
  (select pg_catalog.count(*)::int from public.list_salons() where slug like 'dir-%'),
  2,
  'el listado solo trae los salones que han activado salir'
);
select results_eq(
  $$ select slug from public.list_salons('LLEIDA') where slug like 'dir-%' $$,
  array['dir-lleidatana'],
  'el filtro por población no distingue mayúsculas'
);
select results_eq(
  $$ select slug from public.list_salons('  palma ') where slug like 'dir-%' $$,
  array['dir-palmesana'],
  'ni espacios de sobra'
);
select is(
  (select pg_catalog.count(*)::int from public.list_salons('Lleid%') where slug like 'dir-%'),
  0,
  'lo que se escribe no se interpreta como patrón'
);
select results_eq(
  $$ select city, salons from public.list_salon_cities() where city in ('Lleida', 'Palma') order by city $$,
  $$ values ('Lleida'::text, 1), ('Palma'::text, 1) $$,
  'las poblaciones solo cuentan los salones visibles'
);
select is(
  (select pg_catalog.count(*)::int from public.list_salons(null, true) where slug like 'demo-%'),
  0,
  'sin modo prueba en la base de datos no salen los salones de la demo'
);
select throws_ok(
  $$ select app.demo_seed_december() $$,
  '42501', 'demo only in test mode',
  'la demo de diciembre se niega sin el modo prueba'
);

-- Demo de diciembre
update app.environment set test_mode = true;
select app.demo_refresh();

select is(
  (select pg_catalog.count(*)::int from public.list_salons(null, true)
   where slug like 'demo-%' and slug not like 'demo-manacor-%'),
  11,
  'con el modo prueba salen las once peluquerías demo inventadas (las de Manacor se cuentan aparte)'
);
select is(
  (select pg_catalog.count(*)::int from public.list_salons(null, false) where slug like 'demo-%'),
  0,
  'si la web no está en modo prueba, no salen aunque la base de datos sí lo esté'
);
select results_eq(
  $$ select city from public.list_salon_cities(true) where city in ('Palma', 'Inca', 'Sóller', 'Manacor', 'Badalona') order by city $$,
  $$ values ('Badalona'::text), ('Inca'), ('Manacor'), ('Palma'), ('Sóller') $$,
  'hay peluquerías en varias poblaciones de Mallorca y en Badalona'
);
select ok(
  (select salons from public.list_salon_cities(true) where city = 'Barcelona') >= 4,
  'hay al menos cuatro peluquerías demo en Barcelona'
);
select is(
  (select pg_catalog.count(*)::int from public.salons s
   where s.id = any (select pg_catalog.format('de5a0000-0000-4000-8000-%s', pg_catalog.lpad(n::text, 12, '0'))::uuid
                     from pg_catalog.generate_series(3, 11) n)
     and app.is_demo_salon(s.id)),
  9,
  'las nueve peluquerías nuevas cuentan como demo (app.demo_reset las borra)'
);
select ok(
  not exists (
    select 1
    from public.salons s
    where app.is_demo_salon(s.id)
      and s.slug not like 'demo-manacor-%'
      and not exists (
        select 1 from public.appointments a
        where a.salon_id = s.id
          and a.starts_at >= timestamptz '2026-12-01 00:00+01'
          and a.starts_at < timestamptz '2027-01-01 00:00+01'
      )
  ),
  'todas las peluquerías demo inventadas tienen citas en diciembre de 2026'
);
select ok(
  exists (select 1 from public.appointments a where a.starts_at >= timestamptz '2026-12-28 00:00+01'
          and a.starts_at < timestamptz '2027-01-01 00:00+01'),
  'las citas llegan hasta final de mes'
);
select ok(
  not exists (
    select 1 from public.appointments a
    join public.salon_closures c on c.salon_id = a.salon_id
     and (a.starts_at at time zone 'Europe/Madrid')::date between c.starts_on and c.ends_on
    where a.salon_id = any (select pg_catalog.format('de5a0000-0000-4000-8000-%s', pg_catalog.lpad(n::text, 12, '0'))::uuid
                            from pg_catalog.generate_series(3, 11) n)
  ),
  'no hay citas en los días de cierre'
);
select ok(
  not exists (
    select 1 from public.appointment_segments x
    join public.appointment_segments y
      on y.staff_id = x.staff_id and y.id <> x.id and y.during && x.during
     and x.kind = 'active' and y.kind = 'active' and x.is_blocking and y.is_blocking
  ),
  'ningún profesional tiene dos citas a la vez'
);

-- Peluquerías de Manacor (nombres de OpenStreetMap): sin citas ni nombres de personas
select is(
  (select pg_catalog.count(*)::int from public.list_salons('Manacor', true) where slug like 'demo-manacor-%'),
  18,
  'la demo trae las dieciocho peluquerías de Manacor'
);
select ok(
  not exists (
    select 1 from public.salons s where s.slug like 'demo-manacor-%' and s.name not like '% (demo)'
  ),
  'todas las de Manacor llevan (demo)'
);
select ok(
  not exists (
    select 1 from public.salons s
    where s.slug like 'demo-manacor-%'
      and not exists (
        select 1 from public.appointments a
        where a.salon_id = s.id and a.starts_at >= now() and a.status = 'confirmed'
      )
  ),
  'todas las de Manacor tienen citas futuras confirmadas'
);

-- Historial demo: tres meses de citas pasadas en los 12 primeros salones del listado
select is(
  (select pg_catalog.count(*)::int from (
     select s.id from public.salons s
     where app.is_demo_salon(s.id)
     order by app.search_fold(app.salon_city(s.address)) nulls last, s.name, s.slug
     limit 12
   ) f
   where (select pg_catalog.count(*) from public.appointments a
          where a.salon_id = f.id and a.status = 'completed' and a.starts_at < now() - interval '60 days') > 0),
  12,
  'los 12 primeros salones del listado tienen citas completadas de hace más de dos meses'
);
select ok(
  exists (select 1 from public.appointments a where a.status = 'no_show' and a.starts_at < now())
  and exists (select 1 from public.appointments a where a.status = 'cancelled' and a.starts_at < now()),
  'el historial incluye faltas de asistencia y citas anuladas'
);
select ok(
  not exists (select 1 from public.appointments a where a.starts_at < now() - interval '91 days'),
  'el historial no pasa de tres meses'
);
select throws_ok(
  $$ select app.demo_fill_appointments('00000000-0000-4000-8000-000000000001', current_date, current_date, 30) $$,
  '42501', 'not a demo salon',
  'el rellenado de citas demo se niega en un salón que no es demo'
);

select * from finish();
rollback;
