-- Horario del salón y días de cierre (RF-05): horario por defecto, restricciones,
-- aislamiento entre salones, permisos por rol y MFA.
begin;

select plan(22);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000061', 'ha@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000062', 'hb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000063', 'hc@test.local', 'authenticated', 'authenticated');

-- El owner de A tiene la MFA activada (ADR 0007).
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000a6', 'a1111111-0000-4000-8000-000000000061', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000a6', 'Horario A', 'horario-a'),
  ('b2000000-0000-4000-8000-0000000000b6', 'Horario B', 'horario-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000a6', 'a1111111-0000-4000-8000-000000000061', 'owner'),
  ('b2000000-0000-4000-8000-0000000000b6', 'b2222222-0000-4000-8000-000000000062', 'owner'),
  ('a1000000-0000-4000-8000-0000000000a6', 'c3333333-0000-4000-8000-000000000063', 'staff');

insert into public.salon_closures (salon_id, starts_on, ends_on, name)
values ('b2000000-0000-4000-8000-0000000000b6', '2026-12-25', '2026-12-25', 'Navidad B');

select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.working_hours'::regclass),
  'RLS activada en working_hours'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.salon_closures'::regclass),
  'RLS activada en salon_closures'
);

-- Horario por defecto
select is(
  (select pg_catalog.array_agg(weekday order by weekday) from public.working_hours
   where salon_id = 'a1000000-0000-4000-8000-0000000000a6'),
  array[1, 2, 3, 4, 5, 6]::smallint[],
  'un salón nuevo abre de lunes a sábado'
);
select is(
  (select pg_catalog.count(*)::int from public.working_hours
   where salon_id = 'a1000000-0000-4000-8000-0000000000a6'
     and starts_at = '09:30' and ends_at = '20:00'),
  6,
  'de 9:30 a 20:00'
);

-- Restricciones
select throws_ok(
  $$ insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-0000000000a6', 1, '19:00', '21:00') $$,
  '23P01', null, 'dos tramos del mismo día no se pueden solapar'
);
select lives_ok(
  $$ insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-0000000000a6', 7, '10:00', '14:00') $$,
  'otro día sí puede tener su tramo'
);
select throws_ok(
  $$ insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-0000000000a6', 7, '20:00', '19:00') $$,
  '23514', null, 'no puede cerrar antes de abrir'
);
select throws_ok(
  $$ insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-0000000000a6', 0, '10:00', '11:00') $$,
  '23514', null, 'el día de la semana va de 1 (lunes) a 7 (domingo)'
);
select throws_ok(
  $$ insert into public.salon_closures (salon_id, starts_on, ends_on)
     values ('a1000000-0000-4000-8000-0000000000a6', '2026-12-26', '2026-12-25') $$,
  '23514', null, 'un cierre no puede terminar antes de empezar'
);

set local role authenticated;

-- Owner A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000061', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ select public.save_salon_hours('a1000000-0000-4000-8000-0000000000a6',
       '[{"weekday":1,"starts_at":"09:30","ends_at":"14:00"},{"weekday":1,"starts_at":"16:30","ends_at":"20:00"},{"weekday":2,"starts_at":"10:00","ends_at":"19:00"}]') $$,
  'el owner con MFA guarda una jornada partida'
);
select is(
  (select pg_catalog.count(*)::int from public.working_hours where salon_id = 'a1000000-0000-4000-8000-0000000000a6'),
  3,
  'el horario anterior se sustituye entero'
);
select throws_ok(
  $$ select public.save_salon_hours('a1000000-0000-4000-8000-0000000000a6',
       '[{"weekday":3,"starts_at":"08:00","ends_at":"09:00"},{"weekday":3,"starts_at":"10:00","ends_at":"11:00"},{"weekday":3,"starts_at":"12:00","ends_at":"13:00"}]') $$,
  '22023', null, 'como mucho dos tramos por día'
);
select lives_ok(
  $$ insert into public.salon_closures (salon_id, starts_on, ends_on, name)
     values ('a1000000-0000-4000-8000-0000000000a6', '2026-12-25', '2026-12-26', 'Navidad') $$,
  'el owner con MFA añade un cierre'
);
select throws_ok(
  $$ select public.save_salon_hours('b2000000-0000-4000-8000-0000000000b6', '[{"weekday":1,"starts_at":"09:00","ends_at":"10:00"}]') $$,
  '42501', null, 'el owner de A no cambia el horario de B'
);
select throws_ok(
  $$ insert into public.salon_closures (salon_id, starts_on, ends_on)
     values ('b2000000-0000-4000-8000-0000000000b6', '2027-01-01', '2027-01-01') $$,
  '42501', null, 'el owner de A no añade cierres a B'
);
select is((select pg_catalog.count(*)::int from public.salon_closures), 1, 'A no ve los cierres de B');

-- Owner A con la MFA activada, pero sin verificarla en esta sesión (aal1)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000061', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.save_salon_hours('a1000000-0000-4000-8000-0000000000a6', '[]') $$,
  '42501', null, 'sin verificar la MFA en esta sesión, no se cambia el horario'
);

-- Staff de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000063', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select pg_catalog.count(*)::int from public.working_hours),
  3,
  'el staff ve el horario de su salón'
);
select is((select pg_catalog.count(*)::int from public.salon_closures), 1, 'el staff ve los cierres de su salón');
delete from public.salon_closures;
select is((select pg_catalog.count(*)::int from public.salon_closures), 1, 'el staff no puede borrar cierres');

-- Owner B
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000062', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select pg_catalog.count(*)::int from public.working_hours where salon_id = 'a1000000-0000-4000-8000-0000000000a6'),
  0,
  'B no ve el horario de A'
);
delete from public.salon_closures where salon_id = 'a1000000-0000-4000-8000-0000000000a6';
reset role;
select is(
  (select pg_catalog.count(*)::int from public.salon_closures where salon_id = 'a1000000-0000-4000-8000-0000000000a6'),
  1,
  'B no puede borrar los cierres de A'
);

select * from finish();
rollback;
