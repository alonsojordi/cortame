-- Profesionales (RF-11): aislamiento entre salones, permisos por rol y MFA,
-- y que un profesional solo pueda hacer servicios de su propio salón.
begin;

select plan(14);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000011', 'pa@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000022', 'pb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000033', 'pc@test.local', 'authenticated', 'authenticated');

-- El owner de A tiene la MFA activada (ADR 0007).
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000a2', 'a1111111-0000-4000-8000-000000000011', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000aa', 'Equipo A', 'equipo-a'),
  ('b2000000-0000-4000-8000-0000000000bb', 'Equipo B', 'equipo-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000aa', 'a1111111-0000-4000-8000-000000000011', 'owner'),
  ('b2000000-0000-4000-8000-0000000000bb', 'b2222222-0000-4000-8000-000000000022', 'owner'),
  ('a1000000-0000-4000-8000-0000000000aa', 'c3333333-0000-4000-8000-000000000033', 'staff');

insert into public.services (id, salon_id, name)
values
  ('a5000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-0000000000aa', 'Corte A'),
  ('b5000000-0000-4000-8000-0000000000b1', 'b2000000-0000-4000-8000-0000000000bb', 'Corte B');

select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.staff'::regclass),
  'RLS activada en staff'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.staff_services'::regclass),
  'RLS activada en staff_services'
);

set local role authenticated;

-- Owner A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000011', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ select public.save_staff(p_salon_id => 'a1000000-0000-4000-8000-0000000000aa', p_name => 'Toni', p_active => true, p_services => '[{"service_id":"a5000000-0000-4000-8000-0000000000a1","extra_minutes":10}]') $$,
  'el owner con MFA da de alta un profesional con sus servicios'
);
select is(
  (select extra_minutes from public.staff_services ss join public.staff s on s.id = ss.staff_id where s.name = 'Toni'),
  10,
  'guarda los minutos de más del profesional'
);
select throws_ok(
  $$ select public.save_staff(p_salon_id => 'a1000000-0000-4000-8000-0000000000aa', p_name => 'Mal', p_active => true, p_services => '[{"service_id":"b5000000-0000-4000-8000-0000000000b1"}]') $$,
  '23503', null, 'no puede asignar un servicio de otro salón'
);
select throws_ok(
  $$ select public.save_staff(p_salon_id => 'a1000000-0000-4000-8000-0000000000aa', p_name => 'Mal', p_active => true, p_services => '[{"service_id":"a5000000-0000-4000-8000-0000000000a1","extra_minutes":7}]') $$,
  '23514', null, 'los minutos de más van de 5 en 5'
);
select throws_ok(
  $$ select public.save_staff(p_salon_id => 'b2000000-0000-4000-8000-0000000000bb', p_name => 'Intruso', p_active => true, p_services => '[]') $$,
  '42501', null, 'el owner de A no crea profesionales en B'
);

-- Owner A con la MFA activada, pero sin verificarla en esta sesión (aal1)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000011', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.save_staff(p_salon_id => 'a1000000-0000-4000-8000-0000000000aa', p_name => 'Sin MFA', p_active => true, p_services => '[]') $$,
  '42501', null, 'sin verificar la MFA en esta sesión, el owner no puede dar de alta profesionales'
);

-- Staff de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000033', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select count(*)::int from public.staff where name = 'Toni'), 1, 'el staff ve el equipo de su salón');
select is((select count(*)::int from public.staff_services), 1, 'el staff ve qué servicios hace cada profesional');
update public.staff set name = 'Cambiado' where name = 'Toni';
select is((select count(*)::int from public.staff where name = 'Toni'), 1, 'el staff no puede editar el equipo');

-- Owner B
reset role;
select set_config('test.toni', (select id::text from public.staff where name = 'Toni' and salon_id = 'a1000000-0000-4000-8000-0000000000aa'), true);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000022', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is((select count(*)::int from public.staff), 0, 'B no ve el equipo de A');
select is((select count(*)::int from public.staff_services), 0, 'B no ve los servicios del equipo de A');
select throws_ok(
  $$ select public.save_staff(p_salon_id => 'b2000000-0000-4000-8000-0000000000bb', p_staff_id => current_setting('test.toni')::uuid, p_name => 'Robado', p_active => true, p_services => '[]') $$,
  'P0002', 'staff not found', 'B no puede editar un profesional de A aunque conozca su id'
);

reset role;
select * from finish();
rollback;
