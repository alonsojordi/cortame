-- Fichas de cliente (RF-24, RF-60; ADR 0021): permisos por rol, aislamiento entre salones,
-- notas, edición del contacto, unión de fichas y supresión de datos.
begin;

select plan(42);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000002', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000003', 'toni-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

-- La propietaria de A ha activado la MFA: sin aal2 no puede suprimir datos, sea cual sea el
-- modo prueba del entorno.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('f0f0f0f0-0000-4000-8000-0000000000f1', 'a1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Fichas A', 'fichas-a', 'es'),
  ('b2000000-0000-4000-8000-00000000000b', 'Fichas B', 'fichas-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000002', 'reception'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000003', 'staff'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

insert into public.staff (id, salon_id, name, user_id)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni', 'a1111111-0000-4000-8000-000000000003'),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea', null);

-- Salón A: Ana, Ana duplicada y Berta. Salón B: Carla.
insert into public.clients (id, salon_id, name, phone, email)
values
  ('a7000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Ana Soler', '+34600000001', 'ana@example.com'),
  ('a7000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Ana S.', '+34600000002', null),
  ('a7000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-00000000000a', 'Berta Gil', '+34600000003', 'berta@example.com'),
  ('b7000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Carla Ruiz', '+34600000009', null);

-- Citas: una pasada de Ana, una pasada de su duplicada, una futura de Berta.
insert into public.appointments (id, salon_id, client_id, source, status, starts_at, ends_at, contact_name, contact_email)
values
  ('a8000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'manual', 'completed', now() - interval '3 days', now() - interval '3 days' + interval '30 minutes', 'Ana Soler', 'ana@example.com'),
  ('a8000000-0000-4000-8000-0000000000a2', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000002', 'manual', 'completed', now() - interval '5 days', now() - interval '5 days' + interval '30 minutes', 'Ana S.', null),
  ('a8000000-0000-4000-8000-0000000000a3', 'a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000003', 'manual', 'confirmed', now() + interval '2 days', now() + interval '2 days' + interval '30 minutes', 'Berta Gil', 'berta@example.com');
insert into public.appointment_items (appointment_id, salon_id, staff_id, service_name, duration_minutes)
values
  ('a8000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001', 'Corte', 30),
  ('a8000000-0000-4000-8000-0000000000a2', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001', 'Corte', 30),
  ('a8000000-0000-4000-8000-0000000000a3', 'a1000000-0000-4000-8000-00000000000a', 'a6000000-0000-4000-8000-000000000001', 'Corte', 30);

select ok(
  not has_function_privilege('anon', 'public.erase_client(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.merge_clients(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_client_notes(uuid, text)', 'execute'),
  'anon no puede usar las funciones de fichas'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.client_notes'::regclass),
  'client_notes tiene RLS activada'
);

set local role authenticated;

-- ----- Profesional (Toni): notas sí; contacto, unión y supresión no
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);

select lives_ok(
  $$ select public.set_client_notes('a7000000-0000-4000-8000-000000000001', '  Alérgica al amoníaco  ') $$,
  'un profesional escribe las notas privadas'
);
select is(
  (select notes from public.clients where id = 'a7000000-0000-4000-8000-000000000001'),
  'Alérgica al amoníaco',
  'las notas se guardan sin espacios a los lados'
);
select lives_ok(
  $$ select public.add_client_note('a7000000-0000-4000-8000-000000000001', 'Color 6.3 + 20 vol, 35 min') $$,
  'un profesional añade una nota técnica'
);
select is(
  (select count(*)::int from public.client_notes where client_id = 'a7000000-0000-4000-8000-000000000001'),
  1, 'y la ve en la ficha'
);
select throws_ok(
  $$ select public.add_client_note('a7000000-0000-4000-8000-000000000001', '   ') $$,
  '22023', 'invalid note', 'una nota vacía se rechaza'
);
select throws_ok(
  $$ select public.update_client_contact('a7000000-0000-4000-8000-000000000001', 'Otra', '+34600000001', null) $$,
  '42501', 'not allowed', 'un profesional no edita el contacto'
);
select throws_ok(
  $$ select public.merge_clients('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000002') $$,
  '42501', 'not allowed', 'un profesional no une fichas'
);
select throws_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000003') $$,
  '42501', 'not allowed', 'un profesional no suprime datos'
);
select throws_ok(
  $$ insert into public.client_notes (salon_id, client_id, body) values ('a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'directa') $$,
  '42501', null, 'las notas técnicas no se escriben sin la función'
);
select throws_ok(
  $$ update public.clients set name = 'Hackeado' where id = 'a7000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'las fichas no se escriben sin la función'
);

-- ----- Recepción: contacto, unión y notas; no suprime
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);

select lives_ok(
  $$ select public.update_client_contact('a7000000-0000-4000-8000-000000000001', ' Ana Soler Mas ', '+34600000011', 'ANA@Example.com') $$,
  'recepción edita el contacto'
);
select results_eq(
  $$ select name, phone, email from public.clients where id = 'a7000000-0000-4000-8000-000000000001' $$,
  $$ values ('Ana Soler Mas'::text, '+34600000011'::text, 'ana@example.com'::text) $$,
  'el contacto queda limpio y el email en minúsculas'
);
select is(
  (select contact_name from public.appointments where id = 'a8000000-0000-4000-8000-0000000000a1'),
  'Ana Soler', 'las citas conservan el nombre que se dio al reservar (ADR 0019)'
);
select throws_ok(
  $$ select public.update_client_contact('a7000000-0000-4000-8000-000000000001', 'Ana', '+34600000003', null) $$,
  '23505', null, 'no se repite un móvil dentro del salón'
);
select throws_ok(
  $$ select public.update_client_contact('a7000000-0000-4000-8000-000000000001', 'Ana', '12', null) $$,
  '22023', 'invalid phone', 'un móvil no válido se rechaza'
);
select throws_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000003') $$,
  '42501', 'not allowed', 'recepción no suprime datos'
);
-- La nota de Toni la puede borrar recepción
select lives_ok(
  $$ select public.delete_client_note((select id from public.client_notes limit 1)) $$,
  'recepción borra una nota técnica ajena'
);
select is((select count(*)::int from public.client_notes), 0, 'y desaparece');

-- ----- Otro salón: no ve ni toca nada
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);

select is(
  (select count(*)::int from public.clients where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  0, 'el propietario de B no ve los clientes de A'
);
select is(
  (select count(*)::int from public.client_notes where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  0, 'ni sus notas'
);
select throws_ok(
  $$ select public.set_client_notes('a7000000-0000-4000-8000-000000000001', 'espía') $$,
  '42501', 'not allowed', 'no escribe notas en fichas de A'
);
select throws_ok(
  $$ select public.update_client_contact('a7000000-0000-4000-8000-000000000001', 'Espía', '+34699999999', null) $$,
  '42501', 'not allowed', 'no edita fichas de A'
);
select throws_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000001') $$,
  '42501', 'not allowed', 'no suprime clientes de A'
);

-- ----- Propietario A: con citas en el salón, necesita el segundo factor (aal2)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000001') $$,
  '42501', 'not allowed', 'sin el segundo factor, el propietario no suprime datos'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select is(
  (select count(*)::int from public.clients where salon_id = 'b2000000-0000-4000-8000-00000000000b'),
  0, 'el propietario de A no ve clientes de B'
);
select throws_ok(
  $$ select public.merge_clients('a7000000-0000-4000-8000-000000000001', 'b7000000-0000-4000-8000-000000000001') $$,
  'P0002', 'client not found', 'no se une una ficha con la de otro salón'
);
select throws_ok(
  $$ select public.merge_clients('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001') $$,
  '22023', 'two different clients', 'no se une una ficha consigo misma'
);

-- Unión: la ficha duplicada (Ana S.) se funde con la de Ana
select lives_ok(
  $$ select public.set_client_notes('a7000000-0000-4000-8000-000000000002', 'Prefiere por la tarde') $$,
  'el propietario escribe las notas de la duplicada'
);
select lives_ok(
  $$ select public.merge_clients('a7000000-0000-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000002') $$,
  'el propietario une las dos fichas'
);
select is(
  (select count(*)::int from public.clients where id = 'a7000000-0000-4000-8000-000000000002'),
  0, 'la ficha duplicada desaparece'
);
select is(
  (select count(*)::int from public.appointments where client_id = 'a7000000-0000-4000-8000-000000000001'),
  2, 'y sus citas pasan a la ficha que se queda'
);
select is(
  (select notes from public.clients where id = 'a7000000-0000-4000-8000-000000000001'),
  E'Alérgica al amoníaco\n\nPrefiere por la tarde',
  'las notas privadas de las dos se juntan'
);

-- Supresión
select throws_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000003') $$,
  '55000', 'client has upcoming appointments', 'no se suprime a un cliente con citas por venir'
);

reset role;
update public.appointments set status = 'cancelled' where id = 'a8000000-0000-4000-8000-0000000000a3';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select lives_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000001') $$,
  'el propietario suprime los datos de un cliente'
);
select results_eq(
  $$ select name, email, notes, (phone like '+999%'), anonymized_at is not null
     from public.clients where id = 'a7000000-0000-4000-8000-000000000001' $$,
  $$ values ('Cliente suprimido'::text, null::text, null::text, true, true) $$,
  'la ficha queda anonimizada y sin su móvil'
);
select results_eq(
  $$ select count(*)::int, count(distinct contact_name)::int, count(contact_email)::int
     from public.appointments where client_id = 'a7000000-0000-4000-8000-000000000001' $$,
  $$ values (2, 1, 0) $$,
  'sus citas siguen en la agenda sin nombre ni email'
);
select lives_ok(
  $$ select public.erase_client('a7000000-0000-4000-8000-000000000001') $$,
  'suprimir dos veces no falla'
);
select throws_ok(
  $$ select public.update_client_contact('a7000000-0000-4000-8000-000000000001', 'Ana', '+34600000077', null) $$,
  '55000', 'client erased', 'una ficha suprimida ya no se edita'
);

select throws_ok(
  $$ update public.clients set anonymized_at = anonymized_at where false $$,
  '42501', null, 'las fichas siguen sin poder escribirse directamente'
);

-- Una cita nueva no puede colgar de una ficha suprimida
reset role;
select throws_ok(
  $$ insert into public.appointments (salon_id, client_id, source, starts_at, ends_at, contact_name)
     values ('a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'manual',
             now() + interval '9 days', now() + interval '9 days 30 minutes', 'Intrusa') $$,
  '55000', 'client erased', 'no se apuntan citas a una ficha suprimida'
);

select * from finish();
rollback;
