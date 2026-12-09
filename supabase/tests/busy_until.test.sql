-- «Ocupado hasta» (ADR 0046): permisos por rol, aislamiento entre salones, límites de hora,
-- una sola marca activa y que quitarla funciona.
begin;

select plan(16);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-0000000000b1', 'owner-bu@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-0000000000b3', 'toni-bu@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-0000000000b1', 'owner-bu-b@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-0000000000ba', 'Silla BU A', 'silla-bu-a', 'es'),
  ('b2000000-0000-4000-8000-0000000000bb', 'Silla BU B', 'silla-bu-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000ba', 'a1111111-0000-4000-8000-0000000000b1', 'owner'),
  ('a1000000-0000-4000-8000-0000000000ba', 'a1111111-0000-4000-8000-0000000000b3', 'staff'),
  ('b2000000-0000-4000-8000-0000000000bb', 'b2222222-0000-4000-8000-0000000000b1', 'owner');

insert into public.staff (id, salon_id, name, user_id)
values
  ('a6000000-0000-4000-8000-0000000000b1', 'a1000000-0000-4000-8000-0000000000ba', 'Toni', 'a1111111-0000-4000-8000-0000000000b3'),
  ('a6000000-0000-4000-8000-0000000000b2', 'a1000000-0000-4000-8000-0000000000ba', 'Marta', null);

select ok(
  not has_function_privilege('anon', 'public.set_busy_until(uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.clear_busy(uuid)', 'execute'),
  'anon no puede marcar ni quitar «Ocupado hasta»'
);

set local role authenticated;

-- Toni (profesional) se marca a sí mismo
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000b3', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b1', now() + interval '2 hours') $$,
  'un profesional se marca ocupado hasta dentro de 2 horas'
);
select is(
  (select count(*)::int from public.time_off
   where staff_id = 'a6000000-0000-4000-8000-0000000000b1' and kind = 'busy'
     and during @> now() + interval '1 hour'),
  1,
  'queda un tramo que cubre la próxima hora'
);
select lives_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b1', now() + interval '3 hours') $$,
  'puede cambiar la hora'
);
select is(
  (select count(*)::int from public.time_off
   where staff_id = 'a6000000-0000-4000-8000-0000000000b1' and kind = 'busy'),
  1,
  'sigue habiendo una sola marca activa'
);
select throws_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b2', now() + interval '1 hour') $$,
  '42501', null,
  'un profesional no marca a otro compañero'
);
select throws_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b1', now() - interval '1 hour') $$,
  '22023', null,
  'no vale una hora pasada'
);
select throws_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b1', now() + interval '13 hours') $$,
  '22023', null,
  'no vale más de 12 horas'
);

-- Una marca caducada hace días se limpia al marcar de nuevo (no se acumulan)
reset role;
insert into public.time_off (salon_id, staff_id, during, kind)
values ('a1000000-0000-4000-8000-0000000000ba', 'a6000000-0000-4000-8000-0000000000b1',
  tstzrange(now() - interval '5 days', now() - interval '5 days' + interval '1 hour'), 'busy');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000b3', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select public.set_busy_until('a6000000-0000-4000-8000-0000000000b1', now() + interval '1 hour');
select is(
  (select count(*)::int from public.time_off
   where staff_id = 'a6000000-0000-4000-8000-0000000000b1' and kind = 'busy'),
  1,
  'las marcas caducadas se limpian y queda una'
);

-- Los huecos públicos leen time_off: el tramo existe para el salón (members) y no para otro.
select lives_ok(
  $$ select public.clear_busy('a6000000-0000-4000-8000-0000000000b1') $$,
  'quita la marca'
);
select is(
  (select count(*)::int from public.time_off where kind = 'busy'),
  0,
  'ya no hay marca'
);

-- El propietario del salón marca a cualquiera de su salón
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000b1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b2', now() + interval '1 hour') $$,
  'el propietario marca a Marta'
);

-- Recepción marca a cualquiera de su salón
reset role;
insert into auth.users (id, email, aud, role)
values ('a1111111-0000-4000-8000-0000000000b4', 'recep-bu@test.local', 'authenticated', 'authenticated');
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-0000000000ba', 'a1111111-0000-4000-8000-0000000000b4', 'reception');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000b4', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b1', now() + interval '1 hour') $$,
  'recepción marca a Toni'
);

-- El propietario de otro salón no puede marcar ni quitar
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-0000000000b1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.set_busy_until('a6000000-0000-4000-8000-0000000000b2', now() + interval '1 hour') $$,
  '42501', null,
  'otro salón no puede marcar'
);
select throws_ok(
  $$ select public.clear_busy('a6000000-0000-4000-8000-0000000000b2') $$,
  '42501', null,
  'otro salón no puede quitar'
);
select is(
  (select count(*)::int from public.time_off where kind = 'busy'),
  0,
  'otro salón no ve las marcas (RLS)'
);

select * from finish();
rollback;
