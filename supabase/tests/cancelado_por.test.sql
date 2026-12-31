-- Quién cancela (RF-72, ADR 0058): la agenda del salón marca «salon», el enlace del cliente
-- (service_role) marca «client», y las cancelaciones del salón no cuentan como tardías.
begin;

select plan(8);

insert into auth.users (id, email, aud, role)
values ('a1111111-0000-4000-8000-0000000000d1', 'owner-d@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug)
values ('a1000000-0000-4000-8000-0000000000da', 'Cancelado A', 'cancelado-a');
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-0000000000da', 'a1111111-0000-4000-8000-0000000000d1', 'owner');
insert into public.services (id, salon_id, name, buffer_minutes)
values ('a5000000-0000-4000-8000-0000000000d1', 'a1000000-0000-4000-8000-0000000000da', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values ('a5000000-0000-4000-8000-0000000000d1', 'a1000000-0000-4000-8000-0000000000da', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values ('a6000000-0000-4000-8000-0000000000d1', 'a1000000-0000-4000-8000-0000000000da', 'Toni');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('a6000000-0000-4000-8000-0000000000d1', 'a5000000-0000-4000-8000-0000000000d1', 'a1000000-0000-4000-8000-0000000000da', 0);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000d1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-0000000000da', 'a5000000-0000-4000-8000-0000000000d1',
    'a6000000-0000-4000-8000-0000000000d1', '2099-01-05 09:00+00', 'Ana', '+34600000091') $$,
  'se apunta la cita de Ana'
);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-0000000000da', 'a5000000-0000-4000-8000-0000000000d1',
    'a6000000-0000-4000-8000-0000000000d1', '2099-01-05 10:00+00', 'Berta', '+34600000092') $$,
  'se apunta la cita de Berta'
);
-- El salón cancela la de Ana desde la agenda.
select lives_ok(
  $$ select public.cancel_appointment((select id from public.appointments where contact_name = 'Ana')) $$,
  'el salón cancela la cita de Ana'
);
reset role;

select is(
  (select a.cancelled_by from public.appointments a where a.contact_name = 'Ana' and a.salon_id = 'a1000000-0000-4000-8000-0000000000da'),
  'salon', 'la cancelación desde la agenda queda como del salón'
);

-- El cliente cancela la de Berta desde su enlace: lo ejecuta el servidor con service_role.
update public.appointments set manage_token_hash = repeat('d', 64)
where contact_name = 'Berta' and salon_id = 'a1000000-0000-4000-8000-0000000000da';
set local role service_role;
select set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
select lives_ok(
  $$ select public.cancel_appointment_by_token(repeat('d', 64), 0) $$,
  'el cliente cancela desde su enlace'
);
reset role;

select is(
  (select a.cancelled_by from public.appointments a where a.contact_name = 'Berta' and a.salon_id = 'a1000000-0000-4000-8000-0000000000da'),
  'client', 'la cancelación desde el enlace queda como del cliente'
);

select throws_ok(
  $$ update public.appointments set cancelled_by = 'otro' where contact_name = 'Berta' $$,
  '23514', null, 'solo se admite client o salon'
);

-- Nadie escribe cancelled_by por la API: el propietario solo tiene lectura sobre la tabla.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000d1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ update public.appointments set cancelled_by = 'client' where contact_name = 'Ana' $$,
  '42501', null, 'el propietario no puede escribir cancelled_by con un UPDATE directo'
);
reset role;

select * from finish();
rollback;
