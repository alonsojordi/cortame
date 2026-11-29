-- Citas apuntadas desde la agenda (RF-21, RF-28, RF-04): permisos por rol, anti-solape
-- (RF-22) y aislamiento entre salones.
begin;

select plan(24);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000002', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000003', 'toni-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Agenda A', 'agenda-a', 'ca'),
  ('b2000000-0000-4000-8000-00000000000b', 'Agenda B', 'agenda-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000002', 'reception'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000003', 'staff'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

-- Tinte: 60 min, no se reserva online, pero el salón sí puede apuntarlo.
insert into public.services (id, salon_id, name, buffer_minutes, online_bookable)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Tinte', 0, false),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Corte B', 0, true);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 60),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 1, 'active', 30);

-- Toni está enlazado a la cuenta de su profesional; Marta no.
insert into public.staff (id, salon_id, name, user_id)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni', 'a1111111-0000-4000-8000-000000000003'),
  ('a6000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Marta', null),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea', null);
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('a6000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 15),
  ('b6000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 0);

select ok(not has_function_privilege('anon', 'public.create_manual_appointment(uuid, uuid, uuid, timestamptz, text, text, text, boolean)', 'execute'), 'anon no puede apuntar citas');
select ok(not has_function_privilege('anon', 'public.move_appointment(uuid, uuid, timestamptz)', 'execute'), 'anon no puede mover citas');
select ok(not has_function_privilege('anon', 'public.cancel_appointment(uuid)', 'execute'), 'anon no puede cancelar citas');

set local role authenticated;

-- Recepción de A apunta un tinte por teléfono con Toni
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2099-01-05 09:00+00', ' Ana ', '+34600000001') $$,
  'recepción apunta una cita de un servicio que no se reserva online'
);
select results_eq(
  $$ select a.source::text, a.locale, a.ends_at, c.email is null
     from public.appointments a join public.clients c on c.id = a.client_id
     where c.phone = '+34600000001' $$,
  $$ values ('manual', 'ca', '2099-01-05 10:00+00'::timestamptz, true) $$,
  'la cita queda como apuntada en el salón, en el idioma del salón, sin email'
);
select throws_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2099-01-05 09:30+00', 'Berta', '+34600000002') $$,
  '23P01', 'slot taken', 'no se apunta encima de otra cita del mismo profesional'
);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000002', '2099-01-05 09:30+00', 'Berta', '+34600000002',
    'Berta@Example.com', true) $$,
  'con otra profesional, a la misma hora, sí; y como cliente sin cita'
);
select results_eq(
  $$ select a.source::text, a.ends_at, c.email
     from public.appointments a join public.clients c on c.id = a.client_id
     where c.phone = '+34600000002' $$,
  $$ values ('walk_in', '2099-01-05 10:45+00'::timestamptz, 'berta@example.com') $$,
  'Marta tarda 15 minutos más; el email se guarda en minúsculas'
);
select throws_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2000-01-05 09:00+00', 'Carla', '+34600000003') $$,
  '22023', 'start in the past', 'no se rellena el pasado'
);
select throws_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'b5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2099-01-06 09:00+00', 'Carla', '+34600000003') $$,
  'P0002', null, 'no se apunta en A un servicio de B'
);

-- Mover: recepción pasa la cita de Ana a Marta, encima de su propia hora
select lives_ok(
  $$ select public.move_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000001'),
    'a6000000-0000-4000-8000-000000000002', '2099-01-05 11:00+00') $$,
  'recepción mueve una cita a otra profesional y otra hora'
);
select results_eq(
  $$ select a.starts_at, a.ends_at, a.sequence, i.staff_id
     from public.appointments a join public.appointment_items i on i.appointment_id = a.id
     join public.clients c on c.id = a.client_id where c.phone = '+34600000001' $$,
  $$ values ('2099-01-05 11:00+00'::timestamptz, '2099-01-05 12:15+00'::timestamptz, 1,
             'a6000000-0000-4000-8000-000000000002'::uuid) $$,
  'cambian la hora, la duración de Marta y el profesional'
);
select throws_ok(
  $$ select public.move_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000001'),
    'a6000000-0000-4000-8000-000000000002', '2099-01-05 10:30+00') $$,
  '23P01', 'slot taken', 'no se mueve encima de otra cita'
);
select throws_ok(
  $$ select public.move_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000001'),
    'b6000000-0000-4000-8000-000000000001', '2099-01-07 10:00+00') $$,
  'P0002', null, 'no se pasa una cita a un profesional de otro salón'
);

-- Profesional (Toni): solo su agenda
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2099-01-06 09:00+00', 'Dani', '+34600000004') $$,
  'un profesional apunta citas en su propia agenda'
);
select throws_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000002', '2099-01-06 09:00+00', 'Eva', '+34600000005') $$,
  '42501', 'not allowed', 'pero no en la de otra profesional'
);
select throws_ok(
  $$ select public.cancel_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000002')) $$,
  '42501', 'not allowed', 'ni cancela citas de otra profesional'
);
select throws_ok(
  $$ select public.move_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000004'),
    'a6000000-0000-4000-8000-000000000002', '2099-01-06 13:00+00') $$,
  '42501', 'not allowed', 'ni pasa sus citas a la agenda de otra'
);

-- Owner de B: nada en A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2099-01-08 09:00+00', 'Intrusa', '+34600000009') $$,
  '42501', 'not allowed', 'el owner de B no apunta citas en A'
);
select throws_ok(
  $$ select public.cancel_appointment('00000000-0000-4000-8000-000000000000') $$,
  'P0002', null, 'una cita que no existe da P0002'
);

-- Owner de A sin MFA: gestiona todo y cancela
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.cancel_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000002')) $$,
  'el owner cancela una cita'
);
select is(
  (select count(*)::integer from public.appointment_segments s
   join public.appointments a on a.id = s.appointment_id
   join public.clients c on c.id = a.client_id
   where c.phone = '+34600000002' and s.is_blocking),
  0, 'al cancelar, el hueco queda libre'
);
select throws_ok(
  $$ select public.cancel_appointment(
    (select a.id from public.appointments a join public.clients c on c.id = a.client_id where c.phone = '+34600000002')) $$,
  '55000', 'appointment not active', 'una cita cancelada no se cancela otra vez'
);

-- Con MFA verificada, el owner necesita la sesión con MFA (ADR 0007)
reset role;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), 'a1111111-0000-4000-8000-000000000001', 'totp', 'totp', 'verified', now(), now());
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', '2099-01-09 09:00+00', 'Fede', '+34600000006') $$,
  '42501', 'not allowed', 'un owner con MFA activada y sesión sin MFA no apunta citas'
);

select * from finish();
rollback;
