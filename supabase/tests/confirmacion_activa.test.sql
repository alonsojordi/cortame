-- Confirmación activa (RF-43, ADR 0055): el enlace de gestión confirma la asistencia; solo
-- cita activa y futura; confirmar dos veces conserva la primera hora; solo service_role.
begin;

select plan(12);

insert into auth.users (id, email, aud, role)
values ('a1111111-0000-4000-8000-0000000000e1', 'owner-c@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug)
values ('a1000000-0000-4000-8000-0000000000ea', 'Confirmar A', 'confirmar-a');
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-0000000000ea', 'a1111111-0000-4000-8000-0000000000e1', 'owner');
insert into public.services (id, salon_id, name, buffer_minutes)
values ('a5000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000ea', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values ('a5000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000ea', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values ('a6000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000ea', 'Toni');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('a6000000-0000-4000-8000-0000000000e1', 'a5000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000ea', 0);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000e1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-0000000000ea', 'a5000000-0000-4000-8000-0000000000e1',
    'a6000000-0000-4000-8000-0000000000e1', '2099-01-05 09:00+00', 'Ana', '+34600000081') $$,
  'se apunta la cita de Ana'
);
select lives_ok(
  $$ select public.create_manual_appointment(
    'a1000000-0000-4000-8000-0000000000ea', 'a5000000-0000-4000-8000-0000000000e1',
    'a6000000-0000-4000-8000-0000000000e1', '2099-01-05 10:00+00', 'Berta', '+34600000082') $$,
  'se apunta la cita de Berta'
);
reset role;

update public.appointments set manage_token_hash = repeat('a', 64) where contact_name = 'Ana';
update public.appointments set manage_token_hash = repeat('b', 64), status = 'cancelled'
where contact_name = 'Berta';

select ok(
  not has_function_privilege('anon', 'public.confirm_appointment_by_token(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.confirm_appointment_by_token(text)', 'execute'),
  'ni anon ni authenticated pueden confirmar por la API'
);
select ok(
  has_function_privilege('service_role', 'public.confirm_appointment_by_token(text)', 'execute'),
  'el servidor (service_role) sí'
);
select ok(
  (select a.confirmed_at is null from public.appointments a where a.contact_name = 'Ana'),
  'una cita nueva no está confirmada'
);

select lives_ok(
  $$ select public.confirm_appointment_by_token(repeat('a', 64)) $$,
  'el enlace de Ana confirma su cita'
);
select ok(
  (select a.confirmed_at is not null and a.status = 'confirmed' from public.appointments a where a.contact_name = 'Ana'),
  'queda la hora de confirmación y el estado no cambia'
);

-- Confirmar otra vez conserva la primera hora.
update public.appointments set confirmed_at = '2026-01-01 00:00+00' where contact_name = 'Ana';
select lives_ok(
  $$ select public.confirm_appointment_by_token(repeat('a', 64)) $$,
  'confirmar dos veces no falla'
);
select is(
  (select a.confirmed_at from public.appointments a where a.contact_name = 'Ana'),
  '2026-01-01 00:00+00'::timestamptz,
  'conserva la primera hora'
);

-- Si la cita cambia de hora, la confirmación se borra.
update public.appointments set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day'
where contact_name = 'Ana';
select ok(
  (select a.confirmed_at is null from public.appointments a where a.contact_name = 'Ana'),
  'al cambiar de hora se borra la confirmación'
);

select throws_ok(
  $$ select public.confirm_appointment_by_token(repeat('b', 64)) $$, '55000', 'appointment not active',
  'una cita cancelada no se confirma'
);
select throws_ok(
  $$ select public.confirm_appointment_by_token(repeat('c', 64)) $$, 'P0002', 'appointment not found',
  'un enlace desconocido no confirma nada'
);

select * from finish();
rollback;
