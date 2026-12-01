-- Gestionar la cita con el enlace (RF-35): solo el servidor, solo la cita del token,
-- antelación mínima, anti-solape al cambiar de hora (RF-22, RF-37) y hueco liberado al cancelar.
begin;

select plan(27);

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Gestion A', 'gestion-a'),
  ('b2000000-0000-4000-8000-00000000000b', 'Gestion B', 'gestion-b');

insert into public.services (id, salon_id, name, buffer_minutes, online_bookable)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Corte', 5, true),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Corte B', 0, true);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 1, 'active', 30);

insert into public.staff (id, salon_id, name)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni'),
  ('a6000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Marta'),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 10),
  ('a6000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('b6000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 0);

-- Permisos: solo service_role
select ok(not has_function_privilege('anon', 'public.cancel_appointment_by_token(text, integer)', 'execute'), 'anon no puede cancelar');
select ok(not has_function_privilege('authenticated', 'public.cancel_appointment_by_token(text, integer)', 'execute'), 'authenticated no puede cancelar');
select ok(has_function_privilege('service_role', 'public.cancel_appointment_by_token(text, integer)', 'execute'), 'service_role puede cancelar');
select ok(not has_function_privilege('anon', 'public.reschedule_appointment_by_token(text, uuid[], timestamptz, integer)', 'execute'), 'anon no puede cambiar la hora');
select ok(not has_function_privilege('authenticated', 'public.reschedule_appointment_by_token(text, uuid[], timestamptz, integer)', 'execute'), 'authenticated no puede cambiar la hora');
select ok(has_function_privilege('service_role', 'public.reschedule_appointment_by_token(text, uuid[], timestamptz, integer)', 'execute'), 'service_role puede cambiar la hora');

set local role service_role;

-- Tres citas de mañana (a las 10:00, 12:00 y 16:00 UTC) y una que empieza en 30 minutos.
select is(
  (select staff_id from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[],
    date_trunc('day', now()) + interval '1 day 10 hours',
    'Ana', '+34600000001', 'ana@example.com', 'ca', repeat('a', 64))),
  'a6000000-0000-4000-8000-000000000001'::uuid,
  'reserva con hash del token'
);
select is(
  (select locale from public.appointments where manage_token_hash = repeat('a', 64)),
  'ca', 'la cita guarda el idioma de la reserva'
);
select lives_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[],
    date_trunc('day', now()) + interval '1 day 12 hours',
    'Berta', '+34600000002', 'berta@example.com', 'es', repeat('b', 64)) $$,
  'segunda cita con Toni a las 12:00'
);
select lives_ok(
  $$ select * from public.book_appointment(
    'b2000000-0000-4000-8000-00000000000b', 'b5000000-0000-4000-8000-000000000001',
    array['b6000000-0000-4000-8000-000000000001']::uuid[],
    date_trunc('day', now()) + interval '1 day 16 hours',
    'Carla', '+34600000003', 'carla@example.com', 'es', repeat('c', 64)) $$,
  'cita en el salón B'
);
-- Para preparar la cita de dentro de 30 minutos, el salón no pide antelación (RF-36); después
-- vuelve a la de siempre (1 hora).
update public.salons set booking_min_notice_minutes = 0 where id = 'a1000000-0000-4000-8000-00000000000a';
select lives_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000002']::uuid[],
    now() + interval '30 minutes',
    'Dani', '+34600000004', 'dani@example.com', 'es', repeat('d', 64)) $$,
  'cita que empieza en 30 minutos'
);
update public.salons set booking_min_notice_minutes = 60 where id = 'a1000000-0000-4000-8000-00000000000a';

select throws_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000002']::uuid[],
    date_trunc('day', now()) + interval '2 days 10 hours',
    'Eva', '+34600000005', 'eva@example.com', 'es', repeat('a', 64)) $$,
  '23505', null, 'dos citas no pueden compartir enlace'
);

select throws_ok(
  $$ update public.appointments set manage_token_hash = 'no-es-un-hash'
     where manage_token_hash = repeat('a', 64) $$,
  '23514', null, 'el hash del token tiene que ser SHA-256 en hexadecimal'
);

-- Cambiar de hora
select throws_ok(
  $$ select * from public.reschedule_appointment_by_token(
    repeat('a', 64), array['a6000000-0000-4000-8000-000000000001']::uuid[],
    date_trunc('day', now()) + interval '1 day 11 hours 45 minutes', 60) $$,
  '23P01', 'slot taken', 'no se puede mover encima de otra cita del mismo profesional'
);
select is(
  (select starts_at from public.appointments where manage_token_hash = repeat('a', 64)),
  date_trunc('day', now()) + interval '1 day 10 hours',
  'si el hueco nuevo está cogido, la cita se queda como estaba'
);
select is(
  (select count(*)::integer from public.appointment_segments s
   join public.appointments a on a.id = s.appointment_id
   where a.manage_token_hash = repeat('a', 64)),
  1, 'y conserva su tramo'
);

select is(
  (select staff_id from public.reschedule_appointment_by_token(
    repeat('a', 64),
    array['a6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000002']::uuid[],
    date_trunc('day', now()) + interval '1 day 12 hours', 60)),
  'a6000000-0000-4000-8000-000000000002'::uuid,
  '"me da igual": si Toni está ocupado, la mueve con Marta'
);
select results_eq(
  $$ select a.starts_at, a.ends_at, a.sequence, i.staff_id, i.duration_minutes
     from public.appointments a join public.appointment_items i on i.appointment_id = a.id
     where a.manage_token_hash = repeat('a', 64) $$,
  $$ values (date_trunc('day', now()) + interval '1 day 12 hours',
             date_trunc('day', now()) + interval '1 day 12 hours 35 minutes',
             1, 'a6000000-0000-4000-8000-000000000002'::uuid, 35) $$,
  'la cita cambia de hora, de profesional y de duración, y sube su secuencia'
);
select lives_ok(
  $$ select * from public.reschedule_appointment_by_token(
    repeat('a', 64), array['a6000000-0000-4000-8000-000000000002']::uuid[],
    date_trunc('day', now()) + interval '1 day 12 hours 15 minutes', 60) $$,
  'se puede mover a una hora que se cruza con la suya'
);
select throws_ok(
  $$ select * from public.reschedule_appointment_by_token(
    repeat('d', 64), array['a6000000-0000-4000-8000-000000000002']::uuid[],
    date_trunc('day', now()) + interval '3 days', 60) $$,
  '22023', 'too late', 'no se puede cambiar con menos antelación de la mínima'
);
select throws_ok(
  $$ select * from public.reschedule_appointment_by_token(
    repeat('c', 64), array['a6000000-0000-4000-8000-000000000001']::uuid[],
    date_trunc('day', now()) + interval '3 days', 60) $$,
  '23P01', 'slot taken', 'no se puede pasar la cita a un profesional de otro salón'
);

-- Cancelar
select throws_ok(
  $$ select * from public.cancel_appointment_by_token(repeat('e', 64), 60) $$,
  'P0002', 'appointment not found', 'un enlace que no es de ninguna cita no cancela nada'
);
select throws_ok(
  $$ select * from public.cancel_appointment_by_token(repeat('d', 64), 60) $$,
  '22023', 'too late', 'no se puede cancelar con menos antelación de la mínima'
);
select lives_ok(
  $$ select * from public.cancel_appointment_by_token(repeat('b', 64), 60) $$,
  'cancelar la cita de Berta'
);
select results_eq(
  $$ select a.status::text, a.cancelled_at is not null, s.is_blocking
     from public.appointments a join public.appointment_segments s on s.appointment_id = a.id
     where a.manage_token_hash = repeat('b', 64) $$,
  $$ values ('cancelled', true, false) $$,
  'la cita queda cancelada y su hueco libre'
);
select throws_ok(
  $$ select * from public.cancel_appointment_by_token(repeat('b', 64), 60) $$,
  '55000', 'appointment not active', 'una cita cancelada no se cancela otra vez'
);
select throws_ok(
  $$ select * from public.reschedule_appointment_by_token(
    repeat('b', 64), array['a6000000-0000-4000-8000-000000000001']::uuid[],
    date_trunc('day', now()) + interval '3 days', 60) $$,
  '55000', 'appointment not active', 'ni se cambia de hora'
);

select * from finish();
rollback;
