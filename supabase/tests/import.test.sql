-- Importación de clientes y citas desde CSV (RF-63; ADR 0023): solo el propietario, lote
-- atómico, anti-solape sin forzar, deshacer y aislamiento entre salones.
begin;

select plan(38);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000002', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000003', 'toni-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

-- La propietaria de A ha activado la MFA: con aal2 puede importar en cualquier entorno.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('f0f0f0f0-0000-4000-8000-0000000000f1', 'a1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Importar A', 'importar-a', 'ca'),
  ('b2000000-0000-4000-8000-00000000000b', 'Importar B', 'importar-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000002', 'reception'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000003', 'staff'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

insert into public.services (id, salon_id, name, buffer_minutes, online_bookable)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Corte', 0, true),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Corte B', 0, true);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 60),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 1, 'active', 30);
insert into public.staff (id, salon_id, name, user_id)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni', null),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea', null);
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('b6000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 0);

-- Una ficha que ya existía: la importación no la cambia.
insert into public.clients (id, salon_id, name, phone)
values ('a7000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Ana original', '+34600000001');

select ok(not has_function_privilege('anon', 'public.import_data(uuid, text, jsonb)', 'execute'), 'anon no puede importar');
select ok(not has_function_privilege('anon', 'public.undo_import(uuid, uuid)', 'execute'), 'anon no puede deshacer');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.import_batches'::regclass),
  'import_batches tiene RLS activada'
);
select ok(
  not has_table_privilege('authenticated', 'public.import_batches', 'insert')
  and not has_table_privilege('authenticated', 'public.import_batches', 'update')
  and not has_table_privilege('authenticated', 'public.import_batches', 'delete'),
  'nadie escribe lotes directamente'
);

set local role authenticated;

-- ----- Quien no es el propietario con MFA verificada no importa
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
     '[{"row":2,"name":"X","phone":"+34611000001"}]'::jsonb) $$,
  '42501', 'not allowed', 'recepción no importa'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
     '[{"row":2,"name":"X","phone":"+34611000001"}]'::jsonb) $$,
  '42501', 'not allowed', 'un profesional no importa'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
     '[{"row":2,"name":"X","phone":"+34611000001"}]'::jsonb) $$,
  '42501', 'not allowed', 'el propietario de otro salón no importa en este'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
     '[{"row":2,"name":"X","phone":"+34611000001"}]'::jsonb) $$,
  '42501', 'not allowed', 'la propietaria con MFA sin verificar tampoco importa'
);

-- ----- Propietaria de A, con MFA verificada
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'otros', '[{"row":2}]'::jsonb) $$,
  '22023', 'kind not allowed', 'solo se importan clientes o citas'
);
select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients', '[]'::jsonb) $$,
  '22023', 'rows out of range', 'un lote vacío se rechaza'
);
select throws_ok(
  $$ select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
     (select jsonb_agg(jsonb_build_object('row', g + 1, 'name', 'C' || g, 'phone', '+3461' || (1000000 + g)))
      from generate_series(1, 2001) g)) $$,
  '22023', 'rows out of range', 'más de 2000 filas se rechaza'
);
-- Clientes: uno nuevo, uno que ya existía (se respeta su ficha) y uno nuevo con email
select results_eq(
  $$ select (r ->> 'clients_created')::int, (r ->> 'appointments_created')::int, r -> 'conflicts'
     from (select public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
       '[{"row":2,"name":"Luis Gómez","phone":"+34611000001","email":"LUIS@Example.com"},
         {"row":3,"name":"Ana importada","phone":"+34600000001"},
         {"row":4,"name":"Marta","phone":"+34611000002"},
         {"row":5,"name":"Mal","phone":"600"},
         {"row":6,"name":"Suprimida","phone":"+99912345678"},
         {"row":7,"phone":"+34633000001"}]'::jsonb) as r) q $$,
  $$ values (2, 0, '[{"row": 5, "code": "invalid"}, {"row": 6, "code": "invalid"}, {"row": 7, "code": "invalid"}]'::jsonb) $$,
  'importar clientes crea los nuevos, no repite el que ya estaba y lista las filas mal formadas sin abortar'
);
select results_eq(
  $$ select name, email from public.clients
     where salon_id = 'a1000000-0000-4000-8000-00000000000a' and phone in ('+34600000001', '+34611000001')
     order by phone $$,
  $$ values ('Ana original', null::text), ('Luis Gómez', 'luis@example.com') $$,
  'la ficha existente no cambia y el email se guarda en minúsculas'
);
select results_eq(
  $$ select b.kind, b.clients_created, b.appointments_created, b.undone_at is null,
            (select count(*)::int from public.clients c where c.import_batch_id = b.id)
     from public.import_batches b where b.salon_id = 'a1000000-0000-4000-8000-00000000000a' $$,
  $$ values ('clients', 2, 0, true, 2) $$,
  'el lote queda apuntado con sus cuentas y sus clientes'
);
select is(
  (select locale from public.clients where phone = '+34611000001'
   and salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  'ca', 'los clientes importados tienen el idioma del salón'
);

-- Citas: una buena, otra que choca con ella, una pasada y un servicio de otro salón
create temp table result_appts as
select public.import_data('a1000000-0000-4000-8000-00000000000a', 'appointments',
  '[{"row":2,"name":"Nuria","phone":"+34622000001","starts_at":"2099-02-02T09:00:00Z",
     "service_id":"a5000000-0000-4000-8000-000000000001","staff_id":"a6000000-0000-4000-8000-000000000001"},
    {"row":3,"name":"Nuria otra","phone":"+34622000002","starts_at":"2099-02-02T09:30:00Z",
     "service_id":"a5000000-0000-4000-8000-000000000001","staff_id":"a6000000-0000-4000-8000-000000000001"},
    {"row":4,"name":"Pasada","phone":"+34622000003","starts_at":"2020-02-02T09:00:00Z",
     "service_id":"a5000000-0000-4000-8000-000000000001","staff_id":"a6000000-0000-4000-8000-000000000001"},
    {"row":5,"name":"Ajeno","phone":"+34622000004","starts_at":"2099-02-03T09:00:00Z",
     "service_id":"b5000000-0000-4000-8000-000000000001","staff_id":"a6000000-0000-4000-8000-000000000001"},
    {"row":6,"name":"Luis","phone":"+34611000001","starts_at":"2099-02-02T10:00:00Z",
     "service_id":"a5000000-0000-4000-8000-000000000001","staff_id":"a6000000-0000-4000-8000-000000000001"},
    {"row":7,"name":"Mal uuid","phone":"+34622000005","starts_at":"2099-02-04T09:00:00Z",
     "service_id":"no-es-un-uuid","staff_id":"a6000000-0000-4000-8000-000000000001"}]'::jsonb) as r;
grant all on result_appts to authenticated;

select is(
  (select (r ->> 'appointments_created')::int from result_appts), 2,
  'se importan las citas que caben'
);
select is(
  (select (r ->> 'clients_created')::int from result_appts), 1,
  'solo se crea el cliente de la cita que sí entró (Luis ya existía)'
);
select is(
  (select jsonb_agg(c order by (c ->> 'row')::int) from result_appts, jsonb_array_elements(r -> 'conflicts') c),
  '[{"row": 3, "code": "overlap"}, {"row": 4, "code": "past"}, {"row": 5, "code": "service"}, {"row": 7, "code": "invalid"}]'::jsonb,
  'las citas que chocan, pasadas o de otro servicio se listan y no se fuerzan'
);
select is(
  (select count(*)::int from public.clients
   where salon_id = 'a1000000-0000-4000-8000-00000000000a' and phone in ('+34622000002', '+34622000003', '+34622000004', '+34622000005')),
  0, 'una cita rechazada no deja su cliente'
);
select results_eq(
  $$ select a.source::text, a.status::text, a.contact_name, a.starts_at, a.ends_at, a.import_batch_id is not null
     from public.appointments a join public.clients c on c.id = a.client_id
     where c.phone = '+34622000001' $$,
  $$ values ('manual', 'confirmed', 'Nuria', '2099-02-02 09:00+00'::timestamptz, '2099-02-02 10:00+00'::timestamptz, true) $$,
  'la cita importada es una cita manual confirmada con la duración del servicio'
);
select is(
  (select count(*)::int from public.appointment_segments
   where staff_id = 'a6000000-0000-4000-8000-000000000001' and is_blocking),
  2, 'cada cita importada ocupa su hueco en la agenda'
);

-- Auditoría: dos importaciones apuntadas, sin datos personales
select is(
  (select count(*)::int from public.audit_log where action = 'import'),
  2, 'cada importación queda en el registro'
);
select ok(
  not exists (select 1 from public.audit_log where to_jsonb(audit_log)::text ~* 'Nuria|Luis|Marta|6110|6220'),
  'el registro no contiene datos de los clientes importados'
);

-- ----- Aislamiento
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select count(*)::int from public.import_batches), 0, 'otro salón no ve los lotes'
);
select throws_ok(
  $$ select public.undo_import('a1000000-0000-4000-8000-00000000000a',
     (select id from (select id from public.import_batches limit 1) x)) $$,
  '42501', 'not allowed', 'otro salón no deshace una importación ajena'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select count(*)::int from public.import_batches), 0, 'recepción no ve los lotes'
);
select throws_ok(
  $$ update public.import_batches set undone_at = now() $$,
  '42501', null, 'nadie cambia un lote desde la API'
);

-- ----- Deshacer
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  (select count(*)::int from public.import_batches), 2, 'la propietaria ve sus lotes'
);

-- Una nota técnica en una de las fichas del primer lote: ese cliente se queda
reset role;
insert into public.client_notes (salon_id, client_id, body)
select salon_id, id, 'Fórmula 6.1' from public.clients
where salon_id = 'a1000000-0000-4000-8000-00000000000a' and phone = '+34611000002';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select is(
  public.undo_import('a1000000-0000-4000-8000-00000000000a',
    (select id from public.import_batches where kind = 'appointments')),
  '{"appointments_removed": 2, "clients_removed": 1}'::jsonb,
  'deshacer las citas borra las citas del lote y el cliente que sigue sin citas ni notas'
);
select is(
  (select count(*)::int from public.clients where phone = '+34611000001'
   and salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  1, 'el cliente que ya existía antes de las citas se conserva'
);
select is(
  (select count(*)::int from public.appointment_segments where is_blocking), 0,
  'el hueco de la agenda queda libre'
);
select throws_ok(
  $$ select public.undo_import('a1000000-0000-4000-8000-00000000000a',
     (select id from public.import_batches where kind = 'appointments')) $$,
  'P0002', 'batch not found', 'un lote solo se deshace una vez'
);
select is(
  public.undo_import('a1000000-0000-4000-8000-00000000000a',
    (select id from public.import_batches where kind = 'clients')),
  '{"appointments_removed": 0, "clients_removed": 1}'::jsonb,
  'deshacer los clientes conserva al que tiene una nota técnica'
);
select results_eq(
  $$ select name from public.clients where salon_id = 'a1000000-0000-4000-8000-00000000000a' order by name $$,
  $$ values ('Ana original'), ('Marta') $$,
  'quedan la ficha original y la que tiene notas'
);
select is(
  (select count(*)::int from public.audit_log where action = 'import_undone'), 2,
  'deshacer también queda en el registro'
);
select is(
  (select count(*)::int from public.audit_log where action in ('client_merged', 'client_purged')), 0,
  'deshacer no se apunta como unir ni limpiar fichas'
);

-- ----- Volumen: 2000 filas en un solo lote
select is(
  (select (public.import_data('a1000000-0000-4000-8000-00000000000a', 'clients',
     (select jsonb_agg(jsonb_build_object('row', g + 1, 'name', 'Cliente ' || g, 'phone', '+3465' || (1000000 + g)))
      from generate_series(1, 2000) g)) ->> 'clients_created')::int),
  2000, 'un lote de 2000 clientes entra entero'
);
select is(
  (select count(*)::int from public.clients where salon_id = 'a1000000-0000-4000-8000-00000000000a'), 2002,
  'y los clientes están todos'
);

select * from finish();
rollback;
