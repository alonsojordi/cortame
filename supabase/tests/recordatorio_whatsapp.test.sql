-- Recordar por WhatsApp a mano (RF-46, ADR 0049): solo quien gestiona la agenda del salón marca
-- la cita como recordada y guarda el hash del enlace nuevo; otro salón no puede; el enlace
-- anterior deja de valer; el token nunca se guarda en claro.
begin;

select plan(14);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-0000000000f1', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-0000000000f1', 'owner-b@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000fa', 'Recuerdos A', 'recuerdos-a'),
  ('b2000000-0000-4000-8000-0000000000fb', 'Recuerdos B', 'recuerdos-b');
insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000fa', 'a1111111-0000-4000-8000-0000000000f1', 'owner'),
  ('b2000000-0000-4000-8000-0000000000fb', 'b2222222-0000-4000-8000-0000000000f1', 'owner');
insert into public.services (id, salon_id, name, buffer_minutes)
values ('a5000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000fa', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values ('a5000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000fa', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values ('a6000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000fa', 'Toni');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('a6000000-0000-4000-8000-0000000000f1', 'a5000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000fa', 0);

-- Dos citas en A: una con un enlace de gestión viejo y otra para anular.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000f1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-0000000000fa', 'a5000000-0000-4000-8000-0000000000f1',
    'a6000000-0000-4000-8000-0000000000f1', '2099-01-05 09:00+00', 'Ana', '+34600000071') $$,
  'se apunta la cita de Ana'
);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-0000000000fa', 'a5000000-0000-4000-8000-0000000000f1',
    'a6000000-0000-4000-8000-0000000000f1', '2099-01-05 10:00+00', 'Berta', '+34600000072') $$,
  'se apunta la cita de Berta'
);
reset role;

update public.appointments set manage_token_hash = repeat('0', 64)
where contact_name = 'Ana';

select ok(not has_function_privilege('anon', 'public.mark_appointment_reminded(uuid, text)', 'execute'),
  'anon no puede marcar recordatorios');
select ok(
  (select a.reminded_at is null from public.appointments a where a.contact_name = 'Ana'),
  'una cita nueva no está recordada'
);

select set_config('test.ana_id', (select id::text from public.appointments where contact_name = 'Ana'), true);

-- El propietario de A marca la cita de Ana con un hash nuevo
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000f1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.mark_appointment_reminded(
    (select id from public.appointments where contact_name = 'Ana'), repeat('a', 64)) $$,
  'el propietario marca la cita como recordada'
);
select results_eq(
  $$ select a.reminded_at is not null, a.manage_token_hash from public.appointments a where a.contact_name = 'Ana' $$,
  $$ values (true, repeat('a', 64)) $$,
  'queda marcada y con el hash nuevo'
);
select is(
  (select count(*)::integer from public.appointments where manage_token_hash = repeat('0', 64)),
  0,
  'el enlace anterior deja de valer'
);
select throws_ok(
  $$ select public.mark_appointment_reminded(
    (select id from public.appointments where contact_name = 'Ana'), 'no-es-un-hash') $$,
  '22023', 'invalid token hash', 'solo se guarda un hash SHA-256 en hexadecimal'
);

-- Citas que no se recuerdan: anuladas
select lives_ok(
  $$ select public.cancel_appointment((select id from public.appointments where contact_name = 'Berta')) $$,
  'se anula la cita de Berta'
);
select throws_ok(
  $$ select public.mark_appointment_reminded(
    (select id from public.appointments where contact_name = 'Berta'), repeat('b', 64)) $$,
  '55000', 'appointment not active', 'una cita anulada no se recuerda'
);

-- El propietario de B no toca las citas de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-0000000000f1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.mark_appointment_reminded(current_setting('test.ana_id')::uuid, repeat('c', 64)) $$,
  '42501', 'not allowed', 'otro salón no puede marcar la cita, aunque conozca su id'
);
select is(
  (select count(*)::integer from public.appointments),
  0,
  'otro salón no ve las citas de A'
);
reset role;

select results_eq(
  $$ select a.manage_token_hash from public.appointments a where a.contact_name = 'Ana' $$,
  $$ values (repeat('a', 64)) $$,
  'el hash de Ana no cambió con el intento de B'
);
select ok(
  not exists (select 1 from public.appointments a where a.contact_name = 'Berta' and a.reminded_at is not null),
  'la cita anulada sigue sin marcar'
);

select * from finish();
rollback;
