-- Reservar con móvil o con email: basta uno de los dos (RF-33, RGPD art. 5.1.c; ADR 0025).
begin;

select plan(29);

insert into public.salons (id, name, slug)
values ('d1000000-0000-4000-8000-00000000000a', 'Contacto A', 'contacto-a');
insert into public.services (id, salon_id, name, buffer_minutes)
values ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values ('d6000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 'Toni');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('d6000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 0);

-- ----- La ficha admite solo móvil o solo email, nunca ninguno
select lives_ok(
  $$ insert into public.clients (salon_id, name, phone) values ('d1000000-0000-4000-8000-00000000000a', 'Solo móvil', '+34600000101') $$,
  'una ficha puede tener solo móvil'
);
select lives_ok(
  $$ insert into public.clients (salon_id, name, email) values ('d1000000-0000-4000-8000-00000000000a', 'Solo email', 'solo@example.com') $$,
  'una ficha puede tener solo email'
);
select throws_ok(
  $$ insert into public.clients (salon_id, name) values ('d1000000-0000-4000-8000-00000000000a', 'Nadie') $$,
  '23514', null, 'una ficha sin móvil ni email se rechaza'
);
select throws_ok(
  $$ insert into public.clients (salon_id, name, email) values ('d1000000-0000-4000-8000-00000000000a', 'Otro', 'solo@example.com') $$,
  '23505', null, 'dos fichas sin móvil no pueden compartir email dentro del salón'
);
select lives_ok(
  $$ insert into public.clients (salon_id, name, phone, email) values ('d1000000-0000-4000-8000-00000000000a', 'Con los dos', '+34600000102', 'familia@example.com') $$,
  'una ficha con móvil puede llevar un email que otra tiene'
);

-- ----- Reserva pública solo con el móvil
select lives_ok(
  $$ select * from public.book_appointment(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       array['d6000000-0000-4000-8000-000000000001']::uuid[], '2099-03-02 10:00+00',
       'Luis', '+34600000201', null, 'es', repeat('a', 64)) $$,
  'se puede reservar solo con el móvil'
);
select is(
  (select a.contact_email from public.appointments a join public.clients c on c.id = a.client_id
   where c.salon_id = 'd1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000201'),
  null, 'la cita no guarda email'
);
select is(
  (select c.email from public.clients c where c.salon_id = 'd1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000201'),
  null, 'ni la ficha'
);

-- ----- Reserva pública solo con el email
select lives_ok(
  $$ select * from public.book_appointment(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       array['d6000000-0000-4000-8000-000000000001']::uuid[], '2099-03-02 11:00+00',
       'Eva', null, 'Eva@Example.com ', 'es', repeat('b', 64)) $$,
  'se puede reservar solo con el email'
);
select is(
  (select count(*)::integer from public.clients where salon_id = 'd1000000-0000-4000-8000-00000000000a' and email = 'eva@example.com' and phone is null),
  1, 'la ficha se crea sin móvil y con el email en minúsculas'
);
select is(
  (select a.contact_email from public.appointments a join public.clients c on c.id = a.client_id
   where c.salon_id = 'd1000000-0000-4000-8000-00000000000a' and c.email = 'eva@example.com'),
  'eva@example.com', 'la cita guarda el email para el correo de confirmación'
);
select lives_ok(
  $$ select * from public.book_appointment(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       array['d6000000-0000-4000-8000-000000000001']::uuid[], '2099-03-02 12:00+00',
       'Eva otra vez', null, 'eva@example.com', 'es', repeat('c', 64)) $$,
  'la misma persona vuelve a reservar con el email'
);
select is(
  (select count(*)::integer from public.clients where salon_id = 'd1000000-0000-4000-8000-00000000000a' and email = 'eva@example.com'),
  1, 'sigue habiendo una sola ficha'
);
select is(
  (select count(*)::integer from public.appointments a join public.clients c on c.id = a.client_id where c.salon_id = 'd1000000-0000-4000-8000-00000000000a' and c.email = 'eva@example.com'),
  2, 'con las dos citas'
);
select is(
  (select c.name from public.clients c where c.salon_id = 'd1000000-0000-4000-8000-00000000000a' and c.email = 'eva@example.com'),
  'Eva', 'y la ficha no se reescribe desde una reserva pública'
);

-- ----- Un email solo no se engancha a la ficha de otra persona que tiene móvil
select lives_ok(
  $$ select * from public.book_appointment(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       array['d6000000-0000-4000-8000-000000000001']::uuid[], '2099-03-02 13:00+00',
       'Hijo', null, 'familia@example.com', 'es', repeat('d', 64)) $$,
  'reservar con un email que ya está en una ficha con móvil'
);
select is(
  (select count(*)::integer from public.appointments a join public.clients c on c.id = a.client_id
   where c.salon_id = 'd1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000102'),
  0, 'la ficha con móvil no recibe la cita de otra persona'
);

-- ----- Sin ninguno de los dos
select throws_ok(
  $$ select * from public.book_appointment(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       array['d6000000-0000-4000-8000-000000000001']::uuid[], '2099-03-02 14:00+00',
       'Nadie', null, null, 'es', repeat('e', 64)) $$,
  '22023', null, 'sin móvil ni email la reserva se rechaza'
);
select throws_ok(
  $$ select * from public.book_appointment(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       array['d6000000-0000-4000-8000-000000000001']::uuid[], '2099-03-02 14:00+00',
       'Nadie', '  ', '', 'es', repeat('e', 64)) $$,
  '22023', null, 'los vacíos cuentan como no dados'
);

-- ----- Reserva combinada
insert into public.services (id, salon_id, name, buffer_minutes)
values ('d5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-00000000000a', 'Barba', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values ('d5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-00000000000a', 1, 'active', 15);
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('d6000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-00000000000a', 0);
select lives_ok(
  $$ select * from public.book_combo(
       'd1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"d5000000-0000-4000-8000-000000000001","staff_id":"d6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"d5000000-0000-4000-8000-000000000002","staff_id":"d6000000-0000-4000-8000-000000000001","offset_minutes":30}]]'::jsonb,
       '2099-03-03 10:00+00', 'Pau', null, 'pau@example.com', 'es', repeat('f', 64)) $$,
  'la reserva combinada también admite solo el email'
);
select throws_ok(
  $$ select * from public.book_combo(
       'd1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"d5000000-0000-4000-8000-000000000001","staff_id":"d6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"d5000000-0000-4000-8000-000000000002","staff_id":"d6000000-0000-4000-8000-000000000001","offset_minutes":30}]]'::jsonb,
       '2099-03-04 10:00+00', 'Pau', null, null, 'es', repeat('g', 64)) $$,
  '22023', null, 'la combinada sin ningún contacto se rechaza'
);

-- ----- Permisos de la función auxiliar
select ok(
  not has_function_privilege('anon', 'app.find_or_create_client(uuid, text, text, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'app.find_or_create_client(uuid, text, text, text, text)', 'execute'),
  'app.find_or_create_client no es llamable desde fuera'
);

-- ----- Fichas: editar el contacto y unir con una ficha sin móvil
insert into auth.users (id, email, aud, role)
values ('d1111111-0000-4000-8000-000000000001', 'owner-d@test.local', 'authenticated', 'authenticated');
insert into public.memberships (salon_id, user_id, role)
values ('d1000000-0000-4000-8000-00000000000a', 'd1111111-0000-4000-8000-000000000001', 'owner');
insert into public.clients (id, salon_id, name, email)
values ('d7000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 'Sin móvil', 'sinmovil@example.com');
insert into public.clients (id, salon_id, name, phone, email)
values ('d7000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-00000000000a', 'Con móvil', '+34600000301', null);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'd1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select throws_ok(
  $$ select public.update_client_contact('d7000000-0000-4000-8000-000000000001', 'Sin móvil', null, null) $$,
  '22023', null, 'editar la ficha sin móvil ni email se rechaza'
);
select lives_ok(
  $$ select public.update_client_contact('d7000000-0000-4000-8000-000000000001', 'Sin móvil', '', 'sinmovil@example.com') $$,
  'editar una ficha dejando el móvil vacío'
);
select is(
  (select phone from public.clients where id = 'd7000000-0000-4000-8000-000000000001'),
  null, 'el móvil vacío se guarda como null'
);
select lives_ok(
  $$ select public.update_client_contact('d7000000-0000-4000-8000-000000000002', 'Con móvil', '+34600000301', '') $$,
  'una ficha puede quedarse solo con el móvil'
);
select throws_ok(
  $$ select public.update_client_contact('d7000000-0000-4000-8000-000000000002', 'Con móvil', '+99912345678', null) $$,
  '22023', null, 'el prefijo reservado +999 sigue rechazado'
);
select lives_ok(
  $$ select public.merge_clients('d7000000-0000-4000-8000-000000000001', 'd7000000-0000-4000-8000-000000000002') $$,
  'unir una ficha sin móvil con otra que lo tiene'
);
select is(
  (select phone from public.clients where id = 'd7000000-0000-4000-8000-000000000001'),
  '+34600000301', 'la ficha que se queda hereda el móvil que no tenía'
);

select * from finish();
rollback;
