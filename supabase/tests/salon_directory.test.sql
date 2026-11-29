-- Buscador de salones (ADR 0013, RF-3D).
-- - Solo salen los salones que lo han activado (y los de la demo en modo prueba).
-- - Solo el servidor (service_role) puede buscar; anon y authenticated, no.
-- - Solo el owner de un salón cambia si aparece, y nunca el de otro salón.
begin;

select plan(19);

-- Estructura y permisos
select has_column('public', 'salons', 'listed', 'existe salons.listed');
select col_default_is('public', 'salons', 'listed', 'false', 'un salón no aparece en el buscador por defecto');
select ok(
  not has_function_privilege('anon', 'public.search_salons(text, boolean)', 'execute'),
  'anon no puede llamar a la búsqueda por la API'
);
select ok(
  not has_function_privilege('authenticated', 'public.search_salons(text, boolean)', 'execute'),
  'authenticated no puede llamar a la búsqueda por la API'
);
select ok(
  has_function_privilege('service_role', 'public.search_salons(text, boolean)', 'execute'),
  'el servidor de la web sí puede buscar'
);
select ok(
  (select p.prosecdef and 'search_path=""' = any (p.proconfig) from pg_catalog.pg_proc p
   where p.oid = 'public.search_salons(text, boolean)'::regprocedure),
  'la búsqueda es security definer con search_path vacío'
);

-- Datos: A visible, B oculto; un owner en cada uno.
insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-0000000000d1', 'dir-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-0000000000d2', 'dir-b@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug, address, listed)
values
  ('a1000000-0000-4000-8000-0000000000d1', 'Peluquería Zubizarreta', 'zubizarreta-visible', 'Plaça Major 3, Lleida', true),
  ('b2000000-0000-4000-8000-0000000000d2', 'Barbería Zubizarreta Oculta', 'zubizarreta-oculta', 'Calle Falsa 1, Lleida', false);

insert into public.memberships (user_id, salon_id, role)
values
  ('a1111111-0000-4000-8000-0000000000d1', 'a1000000-0000-4000-8000-0000000000d1', 'owner'),
  ('b2222222-0000-4000-8000-0000000000d2', 'b2000000-0000-4000-8000-0000000000d2', 'owner');

-- Búsqueda (como la llama el servidor)
update app.environment set test_mode = false;

select results_eq(
  $$ select slug from public.search_salons('zubizarreta') $$,
  array['zubizarreta-visible'],
  'solo sale el salón que lo ha activado'
);
select results_eq(
  $$ select slug from public.search_salons('zubizarreta peluqueria') $$,
  $$ select null::text where false $$,
  'busca el texto seguido, no palabras sueltas en otro orden'
);
select results_eq(
  $$ select slug from public.search_salons('  PELUQUERIA ZUBIZ ') $$,
  array['zubizarreta-visible'],
  'sin distinguir mayúsculas ni tildes, y sin espacios de sobra'
);
select results_eq(
  $$ select slug from public.search_salons('plaça major 3, lleida') $$,
  array['zubizarreta-visible'],
  'también por la dirección'
);
select is(
  (select pg_catalog.count(*)::int from public.search_salons('z')),
  0,
  'con una sola letra no devuelve nada'
);
select is(
  (select pg_catalog.count(*)::int from public.search_salons('%%')),
  0,
  'lo que se escribe no se interpreta como patrón'
);
select is(
  (select pg_catalog.count(*)::int from public.search_salons('(demo)', true)),
  0,
  'sin modo prueba en la base de datos, los salones de la demo no salen'
);

update app.environment set test_mode = true;
select is(
  (select pg_catalog.count(*)::int from public.search_salons('(demo)')),
  0,
  'si la web no está en modo prueba, los salones de la demo no salen'
);
select ok(
  (select pg_catalog.count(*)::int from public.search_salons('(demo)', true)) >= 1,
  'con la web y la base de datos en modo prueba salen los salones de la demo'
);
update app.environment set test_mode = false;

-- Quién cambia si un salón aparece
set local role authenticated;

select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000d1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
update public.salons set listed = true where id = 'b2000000-0000-4000-8000-0000000000d2';
update public.salons set listed = false where id = 'a1000000-0000-4000-8000-0000000000d1';

reset role;
select is(
  (select listed from public.salons where id = 'b2000000-0000-4000-8000-0000000000d2'),
  false,
  'el owner de A no puede mostrar el salón B'
);
select is(
  (select listed from public.salons where id = 'a1000000-0000-4000-8000-0000000000d1'),
  false,
  'el owner de A oculta su salón'
);
select is(
  (select pg_catalog.count(*)::int from public.search_salons('zubizarreta')),
  0,
  'al ocultarlo deja de salir en el buscador'
);

set local role anon;
select throws_ok(
  $$ select * from public.search_salons('zubizarreta') $$,
  '42501', null, 'anon recibe permiso denegado al buscar'
);
reset role;

select * from finish();
rollback;
