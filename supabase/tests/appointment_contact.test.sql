-- Datos de contacto de cada cita (ADR 0019, RF-24, RF-33; RGPD art. 5.1.f y 25): dos
-- reservas con el mismo móvil y distinto nombre o email comparten ficha, pero cada cita
-- guarda y usa solo lo que escribió quien la hizo. La ficha no cambia desde la reserva.
begin;

select plan(22);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000002', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Contacto A', 'contacto-a'),
  ('b2000000-0000-4000-8000-00000000000b', 'Contacto B', 'contacto-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000002', 'reception'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

insert into public.services (id, salon_id, name, buffer_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Corte', 0),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni'),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea');
insert into public.staff_services (staff_id, service_id, salon_id)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a'),
  ('b6000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b');

select col_not_null('public', 'appointments', 'contact_name', 'cada cita guarda el nombre de quien la hizo');

-- Ana reserva con su móvil. Después, otra persona reserva con el mismo móvil.
create temporary table booked (who text, appointment_id uuid) on commit drop;
insert into booked
select 'ana', b.appointment_id from public.book_appointment(
  'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
  array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 09:00+00',
  ' Ana Soler ', '+34600000001', 'Ana@Example.com', 'es', null) b;
insert into booked
select 'otra', b.appointment_id from public.book_appointment(
  'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
  array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:00+00',
  'Persona Intrusa', '+34600000001', 'intrusa@example.com', 'ca', null) b;
-- Una tercera reserva con ese móvil y sin email.
insert into booked
select 'sin-email', b.appointment_id from public.book_appointment(
  'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
  array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 11:00+00',
  'Sin Correo', '+34600000001', '', 'es', null) b;

select is(
  (select count(*)::integer from public.clients
   where salon_id = 'a1000000-0000-4000-8000-00000000000a' and phone = '+34600000001'),
  1,
  'las tres citas son de la misma ficha del salón (el móvil identifica al cliente)'
);
select results_eq(
  $$ select c.name, c.email, c.locale from public.clients c
     where c.salon_id = 'a1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000001' $$,
  $$ values ('Ana Soler', 'ana@example.com', 'es') $$,
  'la ficha sigue con los datos de Ana: reservar no la cambia'
);
select results_eq(
  $$ select a.contact_name, a.contact_email from public.appointments a
     join booked b on b.appointment_id = a.id where b.who = 'ana' $$,
  $$ values ('Ana Soler', 'ana@example.com') $$,
  'la cita de Ana guarda su nombre y su email (sin espacios, en minúsculas)'
);
select results_eq(
  $$ select a.contact_name, a.contact_email, a.locale from public.appointments a
     join booked b on b.appointment_id = a.id where b.who = 'otra' $$,
  $$ values ('Persona Intrusa', 'intrusa@example.com', 'ca') $$,
  'la cita de la otra persona guarda solo lo que escribió ella'
);
select results_eq(
  $$ select a.contact_name, a.contact_email from public.appointments a
     join booked b on b.appointment_id = a.id where b.who = 'sin-email' $$,
  $$ values ('Sin Correo', null::text) $$,
  'sin email en la reserva no hay email en la cita, aunque la ficha tenga uno'
);
select is(
  (select count(*)::integer from public.appointments where contact_email = 'ana@example.com'),
  1,
  'el email de Ana solo está en su cita: los correos de las otras no le llegan'
);
select is(
  (select count(*)::integer from public.appointments
   where contact_name = 'Ana Soler' and id <> (select appointment_id from booked where who = 'ana')),
  0,
  'el nombre de Ana no aparece en las citas de otras personas'
);

-- Recepción apunta a mano una cita con el mismo móvil y otros datos.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
create temporary table manual (appointment_id uuid) on commit drop;
insert into manual
select public.create_manual_appointment(
  'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
  'a6000000-0000-4000-8000-000000000001', '2099-01-05 12:00+00',
  'Ana (su hija)', '+34600000001', 'Hija@Example.com');
select results_eq(
  $$ select a.contact_name, a.contact_email from public.appointments a
     join manual m on m.appointment_id = a.id $$,
  $$ values ('Ana (su hija)', 'hija@example.com') $$,
  'la cita apuntada a mano guarda el nombre y el email que se escribieron'
);
select results_eq(
  $$ select c.name, c.email from public.clients c
     where c.salon_id = 'a1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000001' $$,
  $$ values ('Ana Soler', 'ana@example.com') $$,
  'apuntar una cita no cambia la ficha'
);
insert into manual
select public.create_manual_appointment(
  'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
  'a6000000-0000-4000-8000-000000000001', '2099-01-05 13:00+00',
  'Nuevo', '+34600000009', null);
select results_eq(
  $$ select a.contact_name, a.contact_email from public.appointments a
     join public.clients c on c.id = a.client_id where c.phone = '+34600000009' $$,
  $$ values ('Nuevo', null::text) $$,
  'una cita apuntada sin email no tiene email'
);
select is(
  (select count(*)::integer from public.appointments
   where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  5,
  'recepción de A ve las cinco citas de su salón'
);
reset role;

-- El mismo móvil en otro salón es otra ficha.
select lives_ok(
  $$ select public.book_appointment(
    'b2000000-0000-4000-8000-00000000000b', 'b5000000-0000-4000-8000-000000000001',
    array['b6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 09:00+00',
    'Clienta de B', '+34600000001', 'b@example.com', 'es', null) $$,
  'con el mismo móvil se puede reservar en otro salón'
);
select is(
  (select count(*)::integer from public.clients where phone = '+34600000001'),
  2,
  'cada salón tiene su propia ficha para ese móvil'
);

-- Acceso cruzado: el dueño de B no ve nada de A.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select count(*)::integer from public.clients
   where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  0,
  'un salón no ve las fichas de otro'
);
select is(
  (select count(*)::integer from public.appointments
   where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  0,
  'un salón no ve las citas (ni sus datos de contacto) de otro'
);
select results_eq(
  $$ select c.name from public.clients c where c.phone = '+34600000001' $$,
  $$ values ('Clienta de B') $$,
  'con el mismo móvil, B solo ve su ficha'
);
reset role;

-- Citas que el salón crea sin las funciones (la demo): llevan el nombre de su ficha.
insert into public.appointments (id, salon_id, client_id, source, starts_at, ends_at)
select 'a8000000-0000-4000-8000-000000000001', c.salon_id, c.id, 'manual',
       '2099-01-06 09:00+00', '2099-01-06 09:30+00'
from public.clients c
where c.salon_id = 'a1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000001';
select results_eq(
  $$ select contact_name, contact_email from public.appointments
     where id = 'a8000000-0000-4000-8000-000000000001' $$,
  $$ values ('Ana Soler', null::text) $$,
  'una cita del salón sin nombre toma el de la ficha, pero nunca su email'
);
select throws_ok(
  $$ insert into public.appointments (salon_id, client_id, source, starts_at, ends_at, privacy_accepted_at)
     select c.salon_id, c.id, 'online', '2099-01-06 10:00+00', '2099-01-06 10:30+00', now()
     from public.clients c
     where c.salon_id = 'a1000000-0000-4000-8000-00000000000a' and c.phone = '+34600000001' $$,
  '23502', null, 'una reserva online sin nombre de contacto se rechaza'
);
select ok(
  not has_function_privilege('anon', 'app.default_appointment_contact()', 'execute')
  and not has_function_privilege('authenticated', 'app.default_appointment_contact()', 'execute'),
  'nadie llama al disparador por su cuenta'
);

select ok(not has_table_privilege('anon', 'public.appointments', 'select'), 'anon no lee las citas');
select ok(not has_table_privilege('authenticated', 'public.appointments', 'update'), 'nadie con sesión reescribe una cita directamente');

select * from finish();
rollback;
