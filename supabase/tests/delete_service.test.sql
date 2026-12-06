-- Eliminar servicios (RF-10): se borra si no tiene citas, se oculta si las tiene,
-- y solo puede el owner con MFA de ese salón.
begin;

select plan(11);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000003', 'staff-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000a1', 'a1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Borrar A', 'borrar-a'),
  ('b2000000-0000-4000-8000-00000000000b', 'Borrar B', 'borrar-b');
insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000003', 'staff'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

insert into public.services (id, salon_id, name, buffer_minutes, online_bookable)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Sin citas', 0, true),
  ('a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Con citas', 0, true),
  ('a5000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 'Protegido', 0, true);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30),
  ('a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30),
  ('a5000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 0);

select ok(not has_function_privilege('anon', 'public.delete_service(uuid, uuid)', 'execute'), 'anon no puede eliminar servicios');

set local role authenticated;

-- Staff de A: no puede
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.delete_service('a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000003') $$,
  '42501', 'not allowed', 'el staff no puede eliminar servicios'
);

-- Owner de B: no ve el servicio de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.delete_service('b2000000-0000-4000-8000-00000000000b', 'a5000000-0000-4000-8000-000000000003') $$,
  'P0002', 'service not found', 'el owner de B no elimina servicios de A'
);
select throws_ok(
  $$ select public.delete_service('a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000003') $$,
  'P0002', 'service not found', 'ni indicando el salón de A'
);

-- Owner de A sin verificar la MFA: no puede
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.delete_service('a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000003') $$,
  '42501', 'not allowed', 'sin MFA verificada el owner no puede eliminar'
);

-- Owner de A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  public.delete_service('a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001'),
  'deleted', 'un servicio sin citas se elimina'
);
select is(
  (select count(*)::int from public.services where id = 'a5000000-0000-4000-8000-000000000001'),
  0, 'el servicio sin citas ya no existe'
);

select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
    'a6000000-0000-4000-8000-000000000001', '2099-01-05 09:00+00', 'Ana', '+34600000001') $$,
  'se apunta una cita del servicio «Con citas»'
);
select is(
  public.delete_service('a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002'),
  'archived', 'un servicio con citas se oculta en vez de borrarse'
);
select results_eq(
  $$ select active, online_bookable from public.services where id = 'a5000000-0000-4000-8000-000000000002' $$,
  $$ values (false, false) $$,
  'el servicio oculto queda desactivado y sin reserva online'
);
select is(
  (select count(*)::int from public.appointment_items where service_name = 'Con citas' and service_id is not null),
  1, 'la cita conserva su servicio y su historial'
);

select * from finish();
rollback;
