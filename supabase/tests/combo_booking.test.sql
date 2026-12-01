-- Servicios combinados en una reserva (RF-15). La función solo la ejecuta el servidor.
begin;

select plan(22);

insert into public.salons (id, name, slug)
values ('c1000000-0000-4000-8000-00000000000a', 'Combo A', 'combo-a');
insert into public.services (id, salon_id, name, buffer_minutes)
values
  ('c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 'Tinte', 0),
  ('c5000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000a', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 1, 'active', 15),
  ('c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 2, 'processing', 30),
  ('c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 3, 'active', 30),
  ('c5000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000a', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values
  ('c6000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 'Toni'),
  ('c6000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000a', 'Bea');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('c6000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000a', 0),
  ('c6000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000a', 0),
  ('c6000000-0000-4000-8000-000000000002', 'c5000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000a', 0);

create temporary table booked (who text, appointment_id uuid) on commit drop;

-- ----- El corte se hace durante la exposición del tinte
select lives_ok(
  $$ insert into booked select 'combo', b.appointment_id from public.book_combo(
       'c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":15}]]'::jsonb,
       '2099-02-02 10:00+00', 'Ana', '+34600000011', 'ana@example.com', 'es', repeat('c', 64)) b $$,
  'tinte y corte con la misma persona: el corte entra durante la exposición'
);
select is(
  (select count(*)::integer from public.appointment_items where appointment_id = (select appointment_id from booked where who = 'combo')),
  2, 'la cita guarda un servicio por línea'
);
select results_eq(
  $$ select kind::text, lower(during), upper(during) from public.appointment_segments
     where appointment_id = (select appointment_id from booked where who = 'combo')
     order by lower(during), kind $$,
  $$ values ('active', '2099-02-02 10:00+00'::timestamptz, '2099-02-02 10:15+00'::timestamptz),
            ('active', '2099-02-02 10:15+00', '2099-02-02 10:45+00'),
            ('processing', '2099-02-02 10:15+00', '2099-02-02 10:45+00'),
            ('active', '2099-02-02 10:45+00', '2099-02-02 11:15+00') $$,
  'los tramos de los dos servicios: las fases activas no se cruzan'
);
select is(
  (select ends_at from public.appointments where id = (select appointment_id from booked where who = 'combo')),
  '2099-02-02 11:15+00'::timestamptz, 'la cita acaba cuando acaba el último tramo'
);

-- ----- Reglas del cliente y del profesional
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000002","offset_minutes":10}]]'::jsonb,
       '2099-02-03 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  '22023', null, 'dos fases activas a la vez para el mismo cliente se rechazan, aunque sean dos profesionales'
);
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000002","offset_minutes":30}]]'::jsonb,
       '2099-02-03 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  '22023', null, 'el mismo servicio dos veces no se admite'
);
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":5},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":20}]]'::jsonb,
       '2099-02-03 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  '22023', null, 'el primer servicio empieza en el desfase 0'
);
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000002","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000002","offset_minutes":15}]]'::jsonb,
       '2099-02-03 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  'P0002', null, 'un profesional que no hace el servicio no sirve'
);
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0}]]'::jsonb,
       '2099-02-03 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  '22023', null, 'una reserva combinada lleva entre dos y cuatro servicios'
);
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":15}]]'::jsonb,
       '2000-01-01 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  '22023', null, 'no se reserva en el pasado'
);

-- ----- Hueco ocupado
select throws_ok(
  $$ select * from public.book_combo('c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":15}]]'::jsonb,
       '2099-02-02 10:00+00', 'Eva', '+34600000012', null, 'es', null) $$,
  '23P01', null, 'la misma hora con la misma persona ya no está libre'
);
select is(
  (select count(*)::integer from public.appointments where salon_id = 'c1000000-0000-4000-8000-00000000000a'),
  1, 'un intento fallido no deja citas a medias'
);

-- ----- Si una combinación falla, se prueba la siguiente (otro profesional para el corte)
select lives_ok(
  $$ select * from public.book_appointment('c1000000-0000-4000-8000-00000000000a',
       'c5000000-0000-4000-8000-000000000002',
       array['c6000000-0000-4000-8000-000000000001']::uuid[], '2099-02-04 10:15+00',
       'Luis', '+34600000013', null, 'es', repeat('d', 64)) $$,
  'Toni ya tiene un corte a las 10:15'
);
select lives_ok(
  $$ insert into booked select 'fallback', b.appointment_id from public.book_combo(
       'c1000000-0000-4000-8000-00000000000a',
       '[[{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":15}],
         [{"service_id":"c5000000-0000-4000-8000-000000000001","staff_id":"c6000000-0000-4000-8000-000000000001","offset_minutes":0},
          {"service_id":"c5000000-0000-4000-8000-000000000002","staff_id":"c6000000-0000-4000-8000-000000000002","offset_minutes":15}]]'::jsonb,
       '2099-02-04 10:00+00', 'Eva', '+34600000012', null, 'es', repeat('e', 64)) b $$,
  'se prueba la segunda combinación cuando la primera ya no cabe'
);
select is(
  (select i.staff_id from public.appointment_items i
   where i.appointment_id = (select appointment_id from booked where who = 'fallback')
     and i.service_id = 'c5000000-0000-4000-8000-000000000002'),
  'c6000000-0000-4000-8000-000000000002'::uuid, 'el corte lo hace Bea'
);

-- ----- Una cita con varios servicios no se mueve (hasta que haya cambio de hora para combinadas)
select throws_ok(
  $$ update public.appointments set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
     where id = (select appointment_id from booked where who = 'combo') $$,
  '55000', 'combo appointment cannot be moved', 'no se cambia la hora de una cita con varios servicios'
);
select throws_ok(
  $$ delete from public.appointment_segments
     where appointment_id = (select appointment_id from booked where who = 'combo') $$,
  '55000', 'combo appointment cannot be moved', 'mover una cita combinada (aunque sea a la misma hora) no puede borrar sus tramos'
);
select is(
  (select count(*)::integer from public.appointment_segments where appointment_id = (select appointment_id from booked where who = 'combo')),
  4, 'la cita combinada conserva todos sus tramos'
);
select lives_ok(
  $$ update public.appointments set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
     where id = (select b.appointment_id from public.book_appointment('c1000000-0000-4000-8000-00000000000a',
       'c5000000-0000-4000-8000-000000000002', array['c6000000-0000-4000-8000-000000000002']::uuid[],
       '2099-02-05 10:00+00', 'Pau', '+34600000014', null, 'es', null) b) $$,
  'una cita de un solo servicio sigue pudiendo cambiar de hora'
);

-- ----- Permisos
select is(
  has_function_privilege('anon', 'public.book_combo(uuid, jsonb, timestamptz, text, text, text, text, text)', 'execute'),
  false, 'anon no puede reservar combinadas directamente'
);
select is(
  has_function_privilege('authenticated', 'public.book_combo(uuid, jsonb, timestamptz, text, text, text, text, text)', 'execute'),
  false, 'authenticated tampoco'
);
select is(
  has_function_privilege('service_role', 'public.book_combo(uuid, jsonb, timestamptz, text, text, text, text, text)', 'execute'),
  true, 'solo el servidor (service_role)'
);

select * from finish();
rollback;
