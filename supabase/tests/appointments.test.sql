-- Citas (RF-22, RF-31, RF-33, RF-37): aislamiento entre salones, anti-solape en Postgres,
-- reserva pública solo desde el servidor y límite de tasa (RNF-22).
begin;

select plan(27);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'ca@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000002', 'cb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000003', 'cc@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Citas A', 'citas-a'),
  ('b2000000-0000-4000-8000-00000000000b', 'Citas B', 'citas-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000002', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'c3333333-0000-4000-8000-000000000003', 'staff');

-- Salón A: corte de 30 min + 5 de limpieza; tinte no reservable online.
insert into public.services (id, salon_id, name, buffer_minutes, online_bookable)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Corte', 5, true),
  ('a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Tinte', 0, false),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Corte B', 0, true);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30),
  ('a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 60),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 1, 'active', 30);

insert into public.staff (id, salon_id, name)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni'),
  ('a6000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Marta'),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea');
-- Toni tarda 10 minutos más en el corte.
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 10),
  ('a6000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('b6000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 0);

-- RLS activada en las cuatro tablas
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.clients'::regclass), 'RLS activada en clients');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.appointments'::regclass), 'RLS activada en appointments');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.appointment_items'::regclass), 'RLS activada en appointment_items');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.appointment_segments'::regclass), 'RLS activada en appointment_segments');

-- Ni anon ni authenticated pueden reservar ni tocar el límite de tasa
select ok(not has_function_privilege('anon', 'public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text, text)', 'execute'), 'anon no puede ejecutar book_appointment');
select ok(not has_function_privilege('authenticated', 'public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text, text)', 'execute'), 'authenticated no puede ejecutar book_appointment');
select ok(has_function_privilege('service_role', 'public.book_appointment(uuid, uuid, uuid[], timestamptz, text, text, text, text, text)', 'execute'), 'service_role puede ejecutar book_appointment');
select ok(not has_function_privilege('anon', 'public.hit_rate_limit(text, integer, integer)', 'execute'), 'anon no puede ejecutar hit_rate_limit');

-- ---------------------------------------------------------------------------
-- Reserva desde el servidor (service_role)
-- ---------------------------------------------------------------------------
set local role service_role;

select is(
  (select staff_id from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 09:30+00',
    'Ana', '+34600111222', 'Ana@Example.com', 'es')),
  'a6000000-0000-4000-8000-000000000001'::uuid,
  'reserva un corte con Toni'
);
select is(
  (select upper(during) - lower(during) from public.appointment_segments
   where staff_id = 'a6000000-0000-4000-8000-000000000001'),
  interval '45 minutes',
  'ocupa todas las fases + los minutos de Toni + la limpieza (30 + 10 + 5)'
);
select is(
  (select email from public.clients where phone = '+34600111222'),
  'ana@example.com',
  'guarda el email en minúsculas'
);
select ok(
  (select privacy_accepted_at is not null and source = 'online' and status = 'confirmed'
   from public.appointments where salon_id = 'a1000000-0000-4000-8000-00000000000a' limit 1),
  'la cita online queda confirmada y con la privacidad aceptada'
);

-- RF-37: el mismo hueco, otra persona, mismo profesional
select throws_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 09:45+00',
    'Berta', '+34600333444', 'berta@example.com', 'es') $$,
  '23P01', 'slot taken', 'un hueco que se cruza con otra cita se rechaza'
);
select is(
  (select count(*)::integer from public.appointments where salon_id in ('a1000000-0000-4000-8000-00000000000a', 'b2000000-0000-4000-8000-00000000000b')),
  1,
  'el intento rechazado no deja ni cita ni cliente a medias'
);
select is(
  (select count(*)::integer from public.clients where salon_id in ('a1000000-0000-4000-8000-00000000000a', 'b2000000-0000-4000-8000-00000000000b')),
  1,
  'tampoco deja el cliente del intento rechazado'
);

-- "Me da igual": si Toni ya está ocupado, se prueba con Marta
select is(
  (select staff_id from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000002']::uuid[],
    '2099-01-05 09:45+00', 'Berta', '+34600333444', 'berta@example.com', 'ca')),
  'a6000000-0000-4000-8000-000000000002'::uuid,
  'con "me da igual" se asigna al siguiente profesional libre'
);

-- Un tramo que empieza justo cuando acaba otro no se cruza
select lives_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:15+00',
    'Carla', '+34600555666', 'carla@example.com', 'es') $$,
  'una cita que empieza justo al acabar la anterior es válida'
);

-- El mismo móvil reutiliza el cliente y no cambia su nombre
select lives_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000002']::uuid[], '2099-01-06 09:00+00',
    'Otro nombre', '+34600111222', 'otro@example.com', 'es') $$,
  'un cliente que ya existe puede volver a reservar'
);
select is(
  (select name from public.clients where phone = '+34600111222'),
  'Ana',
  'una reserva pública no reescribe los datos de un cliente existente'
);

select throws_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
    array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-07 09:00+00',
    'Dani', '+34600777888', 'dani@example.com', 'es') $$,
  'P0002', 'service not bookable', 'un servicio no reservable online se rechaza'
);
select throws_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'b5000000-0000-4000-8000-000000000001',
    array['b6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-07 09:00+00',
    'Dani', '+34600777888', 'dani@example.com', 'es') $$,
  'P0002', 'service not bookable', 'no se reserva en A un servicio de B'
);
select throws_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[], '2000-01-07 09:00+00',
    'Dani', '+34600777888', 'dani@example.com', 'es') $$,
  '22023', 'start must be in the future', 'no se reserva en el pasado'
);

-- Al cancelar, el hueco se libera
update public.appointments set status = 'cancelled'
where id = (select appointment_id from public.appointment_segments
            where staff_id = 'a6000000-0000-4000-8000-000000000001' and lower(during) = '2099-01-05 09:30+00');
select lives_ok(
  $$ select * from public.book_appointment(
    'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 09:30+00',
    'Eva', '+34600999000', 'eva@example.com', 'es') $$,
  'tras cancelar una cita, su hueco se puede volver a reservar'
);

-- Límite de tasa: 2 intentos permitidos por ventana
select ok(public.hit_rate_limit('test:ip', 2, 600) and public.hit_rate_limit('test:ip', 2, 600)
  and not public.hit_rate_limit('test:ip', 2, 600), 'el tercer intento supera el límite de 2');

-- ---------------------------------------------------------------------------
-- Acceso cruzado entre salones
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;

-- Profesional de A (sin MFA): ve las citas de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select count(*)::integer from public.appointments), 5, 'un miembro de A ve las citas de A');

-- Owner de B: no ve nada de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  (select count(*)::integer from public.appointments) + (select count(*)::integer from public.clients)
  + (select count(*)::integer from public.appointment_items) + (select count(*)::integer from public.appointment_segments),
  0,
  'el owner de B no ve clientes, citas, servicios ni tramos de A'
);
select throws_ok(
  $$ insert into public.clients (salon_id, name, phone) values ('a1000000-0000-4000-8000-00000000000a', 'Intruso', '+34611000000') $$,
  '42501', null, 'nadie escribe clientes directamente'
);

select * from finish();
rollback;
