-- Horario de cada profesional y ausencias (RF-12): horario del salón por defecto,
-- horario propio, aislamiento entre salones, permisos por rol y MFA.
begin;

select plan(18);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000071', 'sa@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000072', 'sb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000073', 'sc@test.local', 'authenticated', 'authenticated');

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000a7', 'a1111111-0000-4000-8000-000000000071', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000a7', 'Turnos A', 'turnos-a'),
  ('b2000000-0000-4000-8000-0000000000b7', 'Turnos B', 'turnos-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000a7', 'a1111111-0000-4000-8000-000000000071', 'owner'),
  ('b2000000-0000-4000-8000-0000000000b7', 'b2222222-0000-4000-8000-000000000072', 'owner'),
  ('a1000000-0000-4000-8000-0000000000a7', 'c3333333-0000-4000-8000-000000000073', 'staff');

insert into public.staff (id, salon_id, name)
values
  ('a7000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-0000000000a7', 'Laia'),
  ('b7000000-0000-4000-8000-0000000000b1', 'b2000000-0000-4000-8000-0000000000b7', 'Marc');

insert into public.time_off (salon_id, staff_id, during, all_day)
values ('b2000000-0000-4000-8000-0000000000b7', 'b7000000-0000-4000-8000-0000000000b1',
        tstzrange('2026-12-01 09:00+01', '2026-12-01 10:00+01'), false);

select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.time_off'::regclass),
  'RLS activada en time_off'
);
select is(
  (select custom_hours from public.staff where id = 'a7000000-0000-4000-8000-0000000000a1'),
  false,
  'por defecto, un profesional trabaja con el horario del salón'
);
select throws_ok(
  $$ insert into public.time_off (salon_id, staff_id, during)
     values ('a1000000-0000-4000-8000-0000000000a7', 'a7000000-0000-4000-8000-0000000000a1',
             tstzrange('2026-12-01 10:00+01', '2026-12-01 09:00+01')) $$,
  '22000', null, 'una ausencia no puede terminar antes de empezar'
);
select throws_ok(
  $$ insert into public.time_off (salon_id, staff_id, during)
     values ('a1000000-0000-4000-8000-0000000000a7', 'b7000000-0000-4000-8000-0000000000b1',
             tstzrange('2026-12-01 09:00+01', '2026-12-01 10:00+01')) $$,
  '23503', null, 'no se puede apuntar una ausencia a un profesional de otro salón'
);
select throws_ok(
  $$ insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-0000000000a7', 'b7000000-0000-4000-8000-0000000000b1', 1, '09:00', '10:00') $$,
  '23503', null, 'no se puede dar horario a un profesional de otro salón'
);

set local role authenticated;

-- Owner A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000071', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ select public.save_staff_hours('a1000000-0000-4000-8000-0000000000a7', 'a7000000-0000-4000-8000-0000000000a1', true,
       '[{"weekday":2,"starts_at":"10:00","ends_at":"14:00"},{"weekday":2,"starts_at":"15:00","ends_at":"19:00"}]') $$,
  'el owner con MFA da un horario propio con descanso'
);
select is(
  (select pg_catalog.count(*)::int from public.working_hours where staff_id = 'a7000000-0000-4000-8000-0000000000a1'),
  2,
  'se guardan los tramos del profesional'
);
select is(
  (select pg_catalog.count(*)::int from public.working_hours
   where salon_id = 'a1000000-0000-4000-8000-0000000000a7' and staff_id is null),
  6,
  'el horario del salón no cambia'
);
select throws_ok(
  $$ insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-0000000000a7', 'a7000000-0000-4000-8000-0000000000a1', 2, '13:00', '16:00') $$,
  '23P01', null, 'los tramos de un profesional no se solapan'
);
select lives_ok(
  $$ select public.save_staff_hours('a1000000-0000-4000-8000-0000000000a7', 'a7000000-0000-4000-8000-0000000000a1', false, '[]') $$,
  'volver al horario del salón'
);
select is(
  (select pg_catalog.count(*)::int from public.working_hours where staff_id = 'a7000000-0000-4000-8000-0000000000a1'),
  0,
  'al volver al horario del salón se borran los tramos propios'
);
select lives_ok(
  $$ insert into public.time_off (salon_id, staff_id, during, all_day)
     values ('a1000000-0000-4000-8000-0000000000a7', 'a7000000-0000-4000-8000-0000000000a1',
             tstzrange('2026-08-02 22:00Z', '2026-08-05 22:00Z'), true) $$,
  'el owner con MFA apunta unas vacaciones'
);
select throws_ok(
  $$ select public.save_staff_hours('b2000000-0000-4000-8000-0000000000b7', 'b7000000-0000-4000-8000-0000000000b1', false, '[]') $$,
  '42501', null, 'el owner de A no cambia el horario de un profesional de B'
);
select is((select pg_catalog.count(*)::int from public.time_off), 1, 'A no ve las ausencias de B');

-- Owner A sin verificar la MFA en esta sesión
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000071', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ insert into public.time_off (salon_id, staff_id, during)
     values ('a1000000-0000-4000-8000-0000000000a7', 'a7000000-0000-4000-8000-0000000000a1',
             tstzrange('2026-12-01 09:00+01', '2026-12-01 10:00+01')) $$,
  '42501', null, 'sin verificar la MFA en esta sesión, no se apuntan ausencias'
);

-- Staff de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000073', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select pg_catalog.count(*)::int from public.time_off), 1, 'el staff ve las ausencias de su salón');
delete from public.time_off;
select is((select pg_catalog.count(*)::int from public.time_off), 1, 'el staff no puede borrar ausencias');

-- Owner B
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000072', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select pg_catalog.count(*)::int from public.time_off where salon_id = 'a1000000-0000-4000-8000-0000000000a7'),
  0,
  'B no ve las ausencias de A'
);

reset role;
select * from finish();
rollback;
