-- Informes sencillos del propietario (RF-72): cifras, casos límite y acceso cruzado.
begin;

select plan(23);

insert into auth.users (id, email, aud, role)
values
  ('e1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('e1111111-0000-4000-8000-000000000002', 'staff-a@test.local', 'authenticated', 'authenticated'),
  ('e1111111-0000-4000-8000-000000000003', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('e2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug, time_zone)
values
  ('e1000000-0000-4000-8000-00000000000a', 'Informe A', 'informe-a', 'Europe/Madrid'),
  ('e2000000-0000-4000-8000-00000000000b', 'Informe B', 'informe-b', 'Europe/Madrid');
insert into public.memberships (salon_id, user_id, role)
values
  ('e1000000-0000-4000-8000-00000000000a', 'e1111111-0000-4000-8000-000000000001', 'owner'),
  ('e1000000-0000-4000-8000-00000000000a', 'e1111111-0000-4000-8000-000000000002', 'staff'),
  ('e1000000-0000-4000-8000-00000000000a', 'e1111111-0000-4000-8000-000000000003', 'reception'),
  ('e2000000-0000-4000-8000-00000000000b', 'e2222222-0000-4000-8000-000000000001', 'owner');
insert into public.staff (id, salon_id, name, sort_order)
values
  ('e6000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000a', 'Toni', 0),
  ('e6000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000a', 'Bea', 1);

-- Horario del salón: lunes y martes de 10 a 14; domingo de 1 a 4 (el 29 de marzo de 2026
-- cambia la hora: de 1:00 a 4:00 hay dos horas reales, no tres).
delete from public.working_hours where salon_id = 'e1000000-0000-4000-8000-00000000000a';
insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
values
  ('e1000000-0000-4000-8000-00000000000a', 1, '10:00', '14:00'),
  ('e1000000-0000-4000-8000-00000000000a', 2, '10:00', '14:00'),
  ('e1000000-0000-4000-8000-00000000000a', 7, '01:00', '04:00');
-- El martes 24 el salón cierra; Toni no está el lunes 23 de 12:00 a 14:00 (11:00-13:00 UTC).
insert into public.salon_closures (salon_id, starts_on, ends_on)
values ('e1000000-0000-4000-8000-00000000000a', '2026-03-24', '2026-03-24');
insert into public.time_off (salon_id, staff_id, during)
values ('e1000000-0000-4000-8000-00000000000a', 'e6000000-0000-4000-8000-000000000001',
        tstzrange('2026-03-23 11:00+00', '2026-03-23 13:00+00'));

insert into public.clients (id, salon_id, name, phone)
values
  ('e7000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-00000000000a', 'Ana', '+34600000001'),
  ('e7000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-00000000000a', 'Beto', '+34600000002'),
  ('e7000000-0000-4000-8000-000000000003', 'e1000000-0000-4000-8000-00000000000a', 'Eva', '+34600000003'),
  ('e7000000-0000-4000-8000-000000000004', 'e1000000-0000-4000-8000-00000000000a', 'Dani', '+34600000004'),
  ('e7000000-0000-4000-8000-000000000005', 'e1000000-0000-4000-8000-00000000000a', 'Fran', '+34600000005');

-- (id, cliente, estado, profesional, servicio, minutos, inicio UTC, cancelada el)
create temporary table seed (
  n integer, client text, status public.appointment_status, staff text, service text,
  minutes integer, starts_at timestamptz, cancelled_at timestamptz
) on commit drop;
insert into seed values
  (1, '1', 'completed', '1', 'Corte', 30, '2026-03-23 09:00+00', null),
  (2, '2', 'no_show',   '1', 'Corte', 30, '2026-03-23 09:30+00', null),
  (3, '1', 'completed', '2', 'Tinte', 60, '2026-03-23 09:00+00', null),
  (4, '2', 'cancelled', '2', 'Corte', 30, '2026-03-24 09:00+00', '2026-03-21 09:00+00'),
  (5, '2', 'cancelled', '2', 'Corte', 30, '2026-03-23 11:00+00', '2026-03-23 09:00+00'),
  -- Domingo 29, ya con la hora de verano (3:00 locales = 1:00 UTC)
  (6, '1', 'completed', '1', 'Corte', 30, '2026-03-29 01:00+00', null),
  -- Cruza la medianoche: del domingo 22 a las 23:30 al lunes 23 a las 00:30 (hora local)
  (7, '3', 'completed', '1', 'Corte', 60, '2026-03-22 22:30+00', null),
  -- Dani vino en enero y tiene cita futura: no cuenta como cliente que no vuelve
  (8, '4', 'completed', '1', 'Corte', 30, '2026-01-12 09:00+00', null),
  (9, '4', 'confirmed', '1', 'Corte', 30, '2099-01-12 09:00+00', null),
  -- Fran vino en febrero pero su ficha está anonimizada: no debe salir en la lista
  (10, '5', 'completed', '1', 'Corte', 30, '2026-02-10 09:00+00', null);

insert into public.appointments (id, salon_id, client_id, status, source, starts_at, ends_at, cancelled_at)
select ('e8000000-0000-4000-8000-0000000000' || lpad(s.n::text, 2, '0'))::uuid, 'e1000000-0000-4000-8000-00000000000a',
       ('e7000000-0000-4000-8000-00000000000' || s.client)::uuid, s.status, 'manual', s.starts_at,
       s.starts_at + make_interval(mins => s.minutes), s.cancelled_at
from seed s;
update public.clients set anonymized_at = now() where id = 'e7000000-0000-4000-8000-000000000005';
insert into public.appointment_items (appointment_id, salon_id, position, staff_id, service_name, duration_minutes)
select ('e8000000-0000-4000-8000-0000000000' || lpad(s.n::text, 2, '0'))::uuid, 'e1000000-0000-4000-8000-00000000000a', 1,
       ('e6000000-0000-4000-8000-00000000000' || s.staff)::uuid, s.service, s.minutes
from seed s;
insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
select ('e8000000-0000-4000-8000-0000000000' || lpad(s.n::text, 2, '0'))::uuid, 'e1000000-0000-4000-8000-00000000000a',
       ('e6000000-0000-4000-8000-00000000000' || s.staff)::uuid,
       tstzrange(s.starts_at, s.starts_at + make_interval(mins => s.minutes)), 'active'
from seed s;

select ok(not has_function_privilege('anon', 'public.salon_report(uuid, date, date, integer)', 'execute'), 'anon no puede pedir informes');

create temporary table rep (r jsonb) on commit drop;
grant all on rep to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ insert into rep select public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8) $$,
  'el propietario pide el informe de la semana del cambio de hora'
);

-- Ocupación
select is((select (o->>'available_minutes')::integer from rep, jsonb_array_elements(r->'occupancy') o where o->>'name' = 'Toni'),
  240, 'Toni: lunes 4 h menos 2 h de ausencia, martes cerrado y domingo 2 h reales por el cambio de hora');
select is((select (o->>'available_minutes')::integer from rep, jsonb_array_elements(r->'occupancy') o where o->>'name' = 'Bea'),
  360, 'Bea: lunes 4 h, martes cerrado, domingo 2 h reales');
select is((select (o->>'booked_minutes')::integer from rep, jsonb_array_elements(r->'occupancy') o where o->>'name' = 'Toni'),
  120, 'Toni: 30 + 30 + 30 y solo la media hora de la cita que cruza la medianoche que cae en el periodo');
select is((select (o->>'booked_minutes')::integer from rep, jsonb_array_elements(r->'occupancy') o where o->>'name' = 'Bea'),
  60, 'Bea: el tinte; las canceladas no ocupan');
select is((select jsonb_array_length(r->'occupancy') from rep), 2, 'una fila por profesional');

-- Ausencias y cancelaciones tardías
select is((select (r->'absences'->>'no_show')::integer from rep), 1, 'una ausencia');
select is((select (r->'absences'->>'late_cancellations')::integer from rep), 1, 'una cancelación tardía (la de 2 h antes)');
select is((select (r->'absences'->>'base')::integer from rep), 5,
  'cuatro citas que debían venir más la cancelada tarde; la cancelada a tiempo no cuenta');
select is((select (r->'absences'->>'percent')::numeric from rep), 40.0, 'dos de cinco son el 40 %');

-- Servicios y clientes
select results_eq(
  $$ select s->>'name', (s->>'count')::integer from rep, jsonb_array_elements(r->'services') s $$,
  $$ values ('Corte'::text, 3), ('Tinte'::text, 1) $$,
  'servicios más pedidos, sin las canceladas'
);
select results_eq(
  $$ select c->>'name' from public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8) r,
       jsonb_array_elements(r->'lapsed_clients') c $$,
  $$ values ('Ana'::text), ('Eva'::text) $$,
  'no vuelven Ana y Eva; Dani tiene cita futura, Beto no ha venido nunca y la ficha anonimizada de Fran no sale'
);
select is((select jsonb_array_length(public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 52)->'lapsed_clients')),
  0, 'con un año de margen nadie ha dejado de venir');

-- Salón sin datos: sin porcentaje inventado
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(public.salon_report('e2000000-0000-4000-8000-00000000000b', '2026-03-23', '2026-03-29', 8)->'absences',
  '{"base": 0, "no_show": 0, "percent": null, "late_cancellations": 0}'::jsonb,
  'un salón sin citas no tiene porcentaje, no un cero');
select is(public.salon_report('e2000000-0000-4000-8000-00000000000b', '2026-03-23', '2026-03-29', 8)->'services',
  '[]'::jsonb, 'un salón sin citas no tiene servicios');

-- Acceso cruzado y validaciones
select throws_ok(
  $$ select public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8) $$,
  '42501', null, 'el propietario de otro salón no ve este informe'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8) $$,
  '42501', null, 'un profesional del salón tampoco: solo el propietario'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8) $$,
  '42501', null, 'recepción tampoco: solo el propietario'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-29', '2026-03-23', 8) $$,
  '22023', null, 'el periodo no puede ir al revés'
);
select throws_ok(
  $$ select public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2028-03-23', 8) $$,
  '22023', null, 'el periodo tiene un máximo'
);

-- Si la cita cancelada tarde la canceló el salón, ya no cuenta como cancelación tardía (ADR 0058).
reset role;
update public.appointments set cancelled_by = 'salon' where id = 'e8000000-0000-4000-8000-000000000005';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  (select (public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8))->'absences'->>'late_cancellations'),
  '0', 'la cancelación tardía del salón no cuenta'
);
select is(
  (select (public.salon_report('e1000000-0000-4000-8000-00000000000a', '2026-03-23', '2026-03-29', 8))->'absences'->>'base'),
  '4', 'y tampoco entra en la base del porcentaje'
);

select * from finish();
rollback;
