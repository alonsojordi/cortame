-- Servicios con fases (RF-10, RF-14): aislamiento entre salones, permisos por rol
-- y MFA, y reglas de las fases en save_service.
begin;

select plan(16);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'sa@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000002', 'sb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000003', 'sc@test.local', 'authenticated', 'authenticated');

-- El owner de A tiene la MFA activada (ADR 0007).
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000a1', 'a1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Servicios A', 'servicios-a'),
  ('b2000000-0000-4000-8000-00000000000b', 'Servicios B', 'servicios-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000002', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'c3333333-0000-4000-8000-000000000003', 'staff');

select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.services'::regclass),
  'RLS activada en services'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.service_phases'::regclass),
  'RLS activada en service_phases'
);

set local role authenticated;

-- Owner A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Tinte', p_category => 'Color', p_price_cents => 3500, p_price_from => true, p_buffer_minutes => 10, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":20},{"kind":"processing","duration_minutes":30},{"kind":"active","duration_minutes":15}]') $$,
  'el owner con MFA crea un servicio por fases'
);
select is(
  (select pg_catalog.array_agg(kind::text || ':' || duration_minutes order by position)
   from public.service_phases p join public.services s on s.id = p.service_id where s.name = 'Tinte' and s.salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  array['active:20', 'processing:30', 'active:15'],
  'guarda las fases en orden'
);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Mal', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"processing","duration_minutes":20},{"kind":"active","duration_minutes":10}]') $$,
  '22023', 'first and last phases must be active', 'la primera fase debe ser activa'
);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Mal', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":10},{"kind":"processing","duration_minutes":10},{"kind":"processing","duration_minutes":10},{"kind":"active","duration_minutes":10}]') $$,
  '22023', 'two processing phases in a row', 'no admite dos exposiciones seguidas'
);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Mal', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[]') $$,
  '22023', 'a service needs between 1 and 10 phases', 'necesita al menos una fase'
);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Mal', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":7}]') $$,
  '23514', null, 'las duraciones van de 5 en 5 minutos'
);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Mal', p_category => null, p_price_cents => null, p_price_from => true, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":30}]') $$,
  '23514', null, 'precio "desde" exige precio'
);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'b2000000-0000-4000-8000-00000000000b', p_service_id => null, p_name => 'Intruso', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":30}]') $$,
  '42501', null, 'el owner de A no crea servicios en B'
);

-- Owner A con la MFA activada, pero sin verificarla en esta sesión (aal1)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.save_service(p_salon_id => 'a1000000-0000-4000-8000-00000000000a', p_service_id => null, p_name => 'Sin MFA', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":30}]') $$,
  '42501', null, 'sin verificar la MFA en esta sesión, el owner no puede crear servicios'
);

-- Staff de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select count(*)::int from public.services where name = 'Tinte'), 1, 'el staff ve los servicios de su salón');
update public.services set name = 'Cambiado' where name = 'Tinte';
select is((select count(*)::int from public.services where name = 'Tinte'), 1, 'el staff no puede editar servicios');

-- Owner B
reset role;
select set_config('test.servicio_a', (select id::text from public.services where name = 'Tinte' and salon_id = 'a1000000-0000-4000-8000-00000000000a'), true);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is((select count(*)::int from public.services), 0, 'B no ve los servicios de A');
select is((select count(*)::int from public.service_phases), 0, 'B no ve las fases de A');
select throws_ok(
  $$ select public.save_service(p_salon_id => 'b2000000-0000-4000-8000-00000000000b', p_service_id => current_setting('test.servicio_a')::uuid, p_name => 'Robado', p_category => null, p_price_cents => null, p_price_from => false, p_buffer_minutes => 0, p_online_bookable => true, p_active => true, p_phases => '[{"kind":"active","duration_minutes":30}]') $$,
  'P0002', 'service not found', 'B no puede editar un servicio de A aunque conozca su id'
);

reset role;
select * from finish();
rollback;
