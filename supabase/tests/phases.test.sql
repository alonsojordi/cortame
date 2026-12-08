-- Fases reales de las citas (RF-11, RF-13, RF-14, RF-22, RF-37) y antelación mínima (RF-36).
-- Una cita guarda un tramo por fase: los `active` no se pueden solapar y los `processing`
-- (exposición) sí, así que otro cliente cabe durante la exposición.
begin;

select plan(36);

insert into public.salons (id, name, slug)
values ('a1000000-0000-4000-8000-00000000000a', 'Fases A', 'fases-a');

-- Tinte: 15 min de aplicación, 30 de exposición, 30 de acabado y 5 de limpieza.
insert into public.services (id, salon_id, name, buffer_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Tinte', 5),
  ('a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 15),
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 2, 'processing', 30),
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 3, 'active', 30),
  ('a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni'),
  ('a6000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Bea'),
  ('a6000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 'Uri');
-- Toni: sin ajuste. Bea: +10 min. Uri: -60 min (no baja de 5 min por fase).
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('a6000000-0000-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 10),
  ('a6000000-0000-4000-8000-000000000003', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', -60);

-- ----- Tramos de un servicio
select results_eq(
  $$ select kind::text, offset_minutes, minutes from app.service_blocks(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
       'a6000000-0000-4000-8000-000000000001', true) order by offset_minutes $$,
  $$ values ('active', 0, 15), ('processing', 15, 30), ('active', 45, 35) $$,
  'el tinte de Toni: aplicación, exposición y acabado con la limpieza al final'
);
select is(
  app.service_minutes('a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
    'a6000000-0000-4000-8000-000000000001', true),
  80, 'ocupa 80 minutos de principio a fin'
);
select results_eq(
  $$ select minutes from app.service_blocks(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
       'a6000000-0000-4000-8000-000000000002', true) order by offset_minutes $$,
  $$ values (15), (30), (45) $$,
  'el ajuste de +10 min de Bea va a su fase activa más larga, y la limpieza al final'
);
select results_eq(
  $$ select minutes from app.service_blocks(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
       'a6000000-0000-4000-8000-000000000003', true) order by offset_minutes $$,
  $$ values (15), (30), (10) $$,
  'un ajuste negativo no deja una fase por debajo de 5 minutos (más 5 de limpieza)'
);
select is(
  (select count(*)::integer from app.service_blocks('a1000000-0000-4000-8000-00000000000a',
     'a5000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002', true)),
  0, 'si el profesional no hace el servicio no hay tramos'
);

-- ----- Reservar un tinte guarda un tramo por fase
create temporary table booked (who text, appointment_id uuid) on commit drop;
insert into booked
select 'tinte', b.appointment_id from public.book_appointment(
  'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
  array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:00+00',
  'Ana', '+34600000001', 'ana@example.com', 'es', repeat('a', 64)) b;

select results_eq(
  $$ select kind::text, lower(during), upper(during) from public.appointment_segments
     where appointment_id = (select appointment_id from booked where who = 'tinte')
     order by lower(during) $$,
  $$ values ('active', '2099-01-05 10:00+00'::timestamptz, '2099-01-05 10:15+00'::timestamptz),
            ('processing', '2099-01-05 10:15+00', '2099-01-05 10:45+00'),
            ('active', '2099-01-05 10:45+00', '2099-01-05 11:20+00') $$,
  'el tinte guarda tres tramos: activo, exposición y activo con la limpieza'
);
select is(
  (select ends_at from public.appointments where id = (select appointment_id from booked where who = 'tinte')),
  '2099-01-05 11:20+00'::timestamptz, 'la cita acaba cuando acaba el último tramo'
);

-- ----- Durante la exposición el mismo profesional atiende a otra persona
select lives_ok(
  $$ insert into booked select 'corte', b.appointment_id from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:15+00',
       'Luis', '+34600000002', null, 'es', repeat('b', 64)) b $$,
  'un corte entero cabe durante la exposición del tinte'
);
select throws_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:00+00',
       'Eva', '+34600000003', null, 'es', null) $$,
  '23P01', null, 'un corte que se cruza con la aplicación del tinte no cabe'
);
select throws_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:30+00',
       'Eva', '+34600000003', null, 'es', null) $$,
  '23P01', null, 'un corte que se cruza con otro corte tampoco'
);
select throws_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 10:45+00',
       'Eva', '+34600000003', null, 'es', null) $$,
  '23P01', null, 'ni uno que se cruza con el acabado del tinte'
);
select lives_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 11:20+00',
       'Eva', '+34600000003', null, 'es', null) $$,
  'justo al acabar la limpieza del tinte ya cabe otra persona'
);

-- ----- Dos tintes a la vez solo si sus fases activas no se pisan
select lives_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000001',
       array['a6000000-0000-4000-8000-000000000002']::uuid[], '2099-01-06 10:00+00',
       'Marta', '+34600000004', null, 'es', null) $$,
  'otro profesional tiene su propia agenda'
);

-- ----- Ninguna restricción impide solapes entre la exposición y una fase activa de otro
select is(
  (select count(*)::integer from public.appointment_segments s
   where s.kind = 'processing'
     and s.salon_id = 'a1000000-0000-4000-8000-00000000000a'
     and exists (select 1 from public.appointment_segments o
                 where o.staff_id = s.staff_id and o.kind = 'active' and o.during && s.during)),
  1, 'la exposición del tinte se solapa con el corte (lo que se busca) y con nada más'
);
select is(
  (select count(*)::integer from public.appointment_segments a
   join public.appointment_segments b on a.staff_id = b.staff_id and a.id < b.id
   where a.kind = 'active' and b.kind = 'active' and a.is_blocking and b.is_blocking
     and a.salon_id = 'a1000000-0000-4000-8000-00000000000a'
     and a.during && b.during),
  0, 'nunca hay dos tramos activos solapados del mismo profesional'
);

-- ----- La restricción sigue siendo la última barrera, también con inserciones directas
select throws_ok(
  $$ insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
     values ((select appointment_id from booked where who = 'corte'),
             'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001',
             tstzrange('2099-01-05 10:20+00', '2099-01-05 10:40+00', '[)'), 'active') $$,
  '23P01', null, 'un tramo activo que se cruza con otro del profesional lo rechaza Postgres'
);
select lives_ok(
  $$ insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
     values ((select appointment_id from booked where who = 'corte'),
             'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001',
             tstzrange('2099-01-05 10:20+00', '2099-01-05 10:40+00', '[)'), 'processing') $$,
  'un tramo de exposición puede cruzarse con uno activo'
);

-- ----- Cambiar de hora desde el enlace conserva un tramo por fase
select lives_ok(
  $$ select * from public.reschedule_appointment_by_token(repeat('a', 64),
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-07 09:00+00', 60) $$,
  'el tinte se mueve a otro día'
);
select is(
  (select count(*)::integer from public.appointment_segments
   where appointment_id = (select appointment_id from booked where who = 'tinte')),
  3, 'sigue teniendo tres tramos'
);
select is(
  (select min(lower(during)) from public.appointment_segments
   where appointment_id = (select appointment_id from booked where who = 'tinte')),
  '2099-01-07 09:00+00'::timestamptz, 'y empiezan a la hora nueva'
);
select lives_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-05 09:45+00',
       'Eva', '+34600000003', null, 'es', null) $$,
  'al mover el tinte queda libre su aplicación'
);

-- ----- Cancelar libera todos los tramos
update public.appointments set status = 'cancelled'
where id = (select appointment_id from booked where who = 'tinte');
select is(
  (select count(*)::integer from public.appointment_segments
   where appointment_id = (select appointment_id from booked where who = 'tinte') and is_blocking),
  0, 'al cancelar, ningún tramo sigue bloqueando'
);
select lives_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], '2099-01-07 09:00+00',
       'Eva', '+34600000003', null, 'es', null) $$,
  'y el hueco se puede volver a reservar'
);

-- ----- Antelación mínima y máxima (RF-36)
select is(
  (select booking_min_notice_minutes from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  60, 'por defecto se pide una hora de antelación'
);
select is(
  (select booking_max_days_ahead from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  60, 'y se reserva con hasta 60 días de antelación'
);
update public.salons set booking_min_notice_minutes = 1440 where id = 'a1000000-0000-4000-8000-00000000000a';
select throws_ok(
  $$ select * from public.book_appointment(
       'a1000000-0000-4000-8000-00000000000a', 'a5000000-0000-4000-8000-000000000002',
       array['a6000000-0000-4000-8000-000000000001']::uuid[], now() + interval '2 hours',
       'Eva', '+34600000003', null, 'es', null) $$,
  '22023', 'too soon', 'con un día de antelación mínima no se reserva para dentro de dos horas'
);
select throws_ok(
  $$ select * from public.reschedule_appointment_by_token(repeat('b', 64),
       array['a6000000-0000-4000-8000-000000000001']::uuid[], now() + interval '2 hours', 0) $$,
  '22023', 'too soon', 'ni se cambia una cita a una hora que no respeta la antelación'
);
select throws_ok(
  $$ update public.salons set booking_min_notice_minutes = 10081 where id = 'a1000000-0000-4000-8000-00000000000a' $$,
  '23514', null, 'la antelación mínima no pasa de una semana'
);
select throws_ok(
  $$ update public.salons set booking_max_days_ahead = 0 where id = 'a1000000-0000-4000-8000-00000000000a' $$,
  '23514', null, 'y el máximo de días no baja de uno'
);
select throws_ok(
  $$ update public.salons set booking_max_days_ahead = 366 where id = 'a1000000-0000-4000-8000-00000000000a' $$,
  '23514', null, 'ni pasa de un año'
);

-- ----- Un servicio sin fase activa al principio y al final no se puede reservar
insert into public.services (id, salon_id, name)
values ('a5000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 'Raro');
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 1, 'processing', 30),
  ('a5000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 2, 'active', 15);
insert into public.staff_services (staff_id, service_id, salon_id)
values ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a');
select is(
  (select count(*)::integer from app.service_blocks('a1000000-0000-4000-8000-00000000000a',
     'a5000000-0000-4000-8000-000000000003', 'a6000000-0000-4000-8000-000000000001', false)),
  0, 'un servicio que empieza en exposición no devuelve tramos'
);
select throws_ok(
  $$ select app.insert_segments(
       (select appointment_id from booked where who = 'tinte'),
       'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001',
       'a5000000-0000-4000-8000-000000000003', '2099-03-01 10:00+00', false) $$,
  'P0002', 'service not available for this staff', 'y no se guardan tramos de él'
);

-- ----- Solo el propietario con MFA cambia la antelación (RLS de salons)
insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000005', 'recep-fases@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000005', 'otro-fases@test.local', 'authenticated', 'authenticated');
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000005', 'reception');

select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000005', 'role', 'authenticated', 'aal', 'aal2')::text, true);
set local role authenticated;
-- Con la RLS real el update afecta a 0 filas; sin permisos de tabla, falla: vale en ambos casos.
do $$ begin
  update public.salons set booking_min_notice_minutes = 0
  where id = 'a1000000-0000-4000-8000-00000000000a';
exception when insufficient_privilege then null; end $$;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000005', 'role', 'authenticated', 'aal', 'aal2')::text, true);
do $$ begin
  update public.salons set booking_max_days_ahead = 365
  where id = 'a1000000-0000-4000-8000-00000000000a';
exception when insufficient_privilege then null; end $$;
reset role;
select is(
  (select booking_min_notice_minutes from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  1440, 'recepción no cambia la antelación'
);
select is(
  (select booking_max_days_ahead from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  60, 'tampoco quien no es de ese salón'
);

-- ----- Permisos
select ok(
  not has_function_privilege('anon', 'app.insert_segments(uuid, uuid, uuid, uuid, timestamptz, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'app.insert_segments(uuid, uuid, uuid, uuid, timestamptz, boolean)', 'execute'),
  'nadie con sesión pública escribe tramos por su cuenta'
);
select ok(
  not has_function_privilege('anon', 'app.service_blocks(uuid, uuid, uuid, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'app.service_blocks(uuid, uuid, uuid, boolean)', 'execute'),
  'ni lee los tramos de un servicio'
);

select * from finish();
rollback;
