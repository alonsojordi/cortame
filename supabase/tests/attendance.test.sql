-- Ha llegado / no ha venido / deshacer (RF-26): permisos por rol, reglas de tiempo y
-- aislamiento entre salones.
begin;

select plan(15);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000003', 'toni-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Silla A', 'silla-a', 'es'),
  ('b2000000-0000-4000-8000-00000000000b', 'Silla B', 'silla-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000003', 'staff'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

insert into public.staff (id, salon_id, name, user_id)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni', 'a1111111-0000-4000-8000-000000000003'),
  ('a6000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Marta', null);

insert into public.clients (id, salon_id, name, phone)
values ('a7000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Ana', '+34600000001');

-- X: Toni, empezó hace 10 min. Y: Marta, empezó hace 10 min. Z: Toni, dentro de 3 h.
-- W: Toni, cancelada.
insert into public.appointments (id, salon_id, client_id, source, status, starts_at, ends_at)
values
  ('a8000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'manual', 'confirmed', now() - interval '10 minutes', now() + interval '20 minutes'),
  ('a8000000-0000-4000-8000-0000000000a2', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'manual', 'confirmed', now() - interval '10 minutes', now() + interval '20 minutes'),
  ('a8000000-0000-4000-8000-0000000000a3', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'manual', 'confirmed', now() + interval '3 hours', now() + interval '200 minutes'),
  ('a8000000-0000-4000-8000-0000000000a4', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'manual', 'cancelled', now() - interval '10 minutes', now() + interval '20 minutes');
insert into public.appointment_items (appointment_id, salon_id, staff_id, service_name, duration_minutes)
values
  ('a8000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001', 'Corte', 30),
  ('a8000000-0000-4000-8000-0000000000a2', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000002', 'Corte', 30),
  ('a8000000-0000-4000-8000-0000000000a3', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001', 'Corte', 30),
  ('a8000000-0000-4000-8000-0000000000a4', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001', 'Corte', 30);

select ok(
  not has_function_privilege('anon', 'public.set_appointment_attendance(uuid, text)', 'execute'),
  'anon no puede marcar la asistencia'
);

set local role authenticated;

-- Toni (profesional) marca su cita de ahora
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a1', 'arrived') $$,
  'un profesional marca que ha llegado el cliente de su cita'
);
select isnt(
  (select arrived_at from public.appointments where id = 'a8000000-0000-4000-8000-0000000000a1'),
  null, 'se guarda la hora de llegada'
);
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a2', 'no_show') $$,
  '42501', 'not allowed', 'un profesional no marca las citas de otro'
);
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a3', 'arrived') $$,
  '55000', 'too early', 'no se marca la llegada de una cita de dentro de horas'
);
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a3', 'no_show') $$,
  '55000', 'not started', 'no se marca "no ha venido" antes de la hora'
);
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a1', 'llegó') $$,
  '22023', 'invalid action', 'solo hay tres acciones'
);
select lives_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a1', 'undo') $$,
  'deshacer la llegada'
);
select is(
  (select arrived_at from public.appointments where id = 'a8000000-0000-4000-8000-0000000000a1'),
  null, 'al deshacer se borra la hora de llegada'
);

-- La propietaria de A marca que no vino la clienta de Marta, y lo deshace
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a2', 'no_show') $$,
  'la propietaria marca que no ha venido'
);
select is(
  (select status::text from public.appointments where id = 'a8000000-0000-4000-8000-0000000000a2'),
  'no_show', 'la cita queda como no presentado'
);
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a4', 'arrived') $$,
  '55000', 'appointment not active', 'una cita cancelada no se marca'
);

-- Llegada y luego cancelada: deshacer no la vuelve a activar (sus tramos ya no bloquean).
reset role;
update public.appointments set arrived_at = now() where id = 'a8000000-0000-4000-8000-0000000000a4';
set local role authenticated;
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a4', 'undo') $$,
  '55000', 'nothing to undo', 'deshacer no reactiva una cita cancelada'
);

-- Nadie escribe la tabla directamente
select throws_ok(
  $$ update public.appointments set arrived_at = now() where id = 'a8000000-0000-4000-8000-0000000000a3' $$,
  '42501', null, 'no se puede cambiar la cita sin la función'
);

-- La propietaria de B no toca las citas de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.set_appointment_attendance('a8000000-0000-4000-8000-0000000000a2', 'undo') $$,
  '42501', 'not allowed', 'otro salón no marca la asistencia'
);

select * from finish();
rollback;
