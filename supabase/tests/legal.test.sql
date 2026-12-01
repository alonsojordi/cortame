-- Contrato de encargo (RGPD art. 28, RNF-52) y borrado de clientes inactivos (RGPD art. 5.1.e,
-- RNF-55): el alta exige el contrato, solo el propietario ve sus aceptaciones, nadie las cambia
-- y el borrado solo toca a quien lleva 24 meses sin citas.
begin;

select plan(32);

insert into auth.users (id, email, aud, role)
values
  ('c1111111-0000-4000-8000-000000000001', 'owner-c@test.local', 'authenticated', 'authenticated'),
  ('c1111111-0000-4000-8000-000000000002', 'staff-c@test.local', 'authenticated', 'authenticated'),
  ('f2222222-0000-4000-8000-000000000001', 'owner-f@test.local', 'authenticated', 'authenticated');

-- Un salón antiguo, de antes del contrato, con un profesional con cuenta.
insert into public.salons (id, name, slug)
values ('c1000000-0000-4000-8000-00000000000c', 'Antiguo C', 'antiguo-c');
insert into public.memberships (salon_id, user_id, role)
values
  ('c1000000-0000-4000-8000-00000000000c', 'c1111111-0000-4000-8000-000000000001', 'owner'),
  ('c1000000-0000-4000-8000-00000000000c', 'c1111111-0000-4000-8000-000000000002', 'staff');

-- Tabla y funciones
select ok(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.processing_agreements'::regclass),
  'processing_agreements tiene RLS'
);
select ok(
  has_table_privilege('authenticated', 'public.processing_agreements', 'select'),
  'authenticated puede leer (la RLS decide qué filas)'
);
select ok(
  not has_table_privilege('authenticated', 'public.processing_agreements', 'insert, update, delete, truncate, references, trigger'),
  'authenticated no tiene ningún otro privilegio sobre la tabla'
);
select ok(
  not has_function_privilege('anon', 'public.accept_processing_agreement(uuid, text)', 'execute'),
  'anon no puede aceptar el contrato'
);
select ok(
  (select 'search_path=""' = any (p.proconfig) from pg_catalog.pg_proc p
   where p.oid = 'public.accept_processing_agreement(uuid, text)'::regprocedure),
  'accept_processing_agreement fija search_path vacío'
);
select ok(
  not has_function_privilege('authenticated', 'app.purge_inactive_clients(integer)', 'execute'),
  'authenticated no puede ejecutar el borrado de clientes'
);
select ok(
  not has_function_privilege('anon', 'app.purge_inactive_clients(integer)', 'execute'),
  'anon no puede ejecutar el borrado de clientes'
);
select hasnt_function(
  'public', 'create_salon', array['text', 'text', 'text', 'text', 'text', 'text'],
  'ya no existe el alta de salón sin contrato'
);

-- Como propietario C, con aal1 y sin MFA activada (ADR 0007)
set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'c1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);

select throws_ok(
  $$ select public.create_salon('Sin contrato', 'sin-contrato-c') $$,
  'P0001',
  'processing agreement required',
  'no se puede crear un salón sin aceptar el contrato'
);
select throws_ok(
  $$ select public.create_salon('Versión vieja', 'version-vieja-c', p_agreement_version => '2020-01-01') $$,
  'P0001',
  'processing agreement required',
  'no vale una versión que no es la vigente'
);
select lives_ok(
  $$ select public.create_salon('Nuevo C', 'nuevo-c', p_agreement_version => '2026-12-01') $$,
  'con la versión vigente se crea el salón'
);
select results_eq(
  $$ select p.version, p.accepted_by from public.processing_agreements p
     join public.salons s on s.id = p.salon_id where s.slug = 'nuevo-c' $$,
  $$ values ('2026-12-01'::text, 'c1111111-0000-4000-8000-000000000001'::uuid) $$,
  'el alta guarda la versión aceptada y quién la aceptó'
);
select ok(
  (select p.accepted_at = now() from public.processing_agreements p
   join public.salons s on s.id = p.salon_id where s.slug = 'nuevo-c'),
  'y cuándo'
);

select is(
  (select count(*)::int from public.processing_agreements where salon_id = 'c1000000-0000-4000-8000-00000000000c'),
  0,
  'el salón antiguo aún no tiene contrato'
);
select throws_ok(
  $$ select public.accept_processing_agreement('c1000000-0000-4000-8000-00000000000c', '2020-01-01') $$,
  'P0001',
  'unknown agreement version',
  'no se acepta una versión desconocida'
);
select lives_ok(
  $$ select public.accept_processing_agreement('c1000000-0000-4000-8000-00000000000c', '2026-12-01') $$,
  'el propietario acepta el contrato de su salón antiguo'
);
select lives_ok(
  $$ select public.accept_processing_agreement('c1000000-0000-4000-8000-00000000000c', '2026-12-01') $$,
  'aceptar otra vez no falla'
);
select is(
  (select count(*)::int from public.processing_agreements where salon_id = 'c1000000-0000-4000-8000-00000000000c'),
  1,
  'y no duplica la aceptación'
);

select throws_ok(
  $$ insert into public.processing_agreements (salon_id, version) values ('c1000000-0000-4000-8000-00000000000c', '2027-01-01') $$,
  '42501',
  null,
  'nadie inserta aceptaciones directamente'
);
select throws_ok(
  $$ update public.processing_agreements set accepted_at = now() - interval '1 year' $$,
  '42501',
  null,
  'nadie cambia una aceptación'
);
select throws_ok(
  $$ delete from public.processing_agreements $$,
  '42501',
  null,
  'nadie borra una aceptación'
);

-- Como profesional del salón C: es miembro, pero no propietario
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'c1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select is(
  (select count(*)::int from public.processing_agreements),
  0,
  'un profesional no ve las aceptaciones de su salón'
);
select throws_ok(
  $$ select public.accept_processing_agreement('c1000000-0000-4000-8000-00000000000c', '2026-12-01') $$,
  '42501',
  'not allowed',
  'un profesional no acepta el contrato por el salón'
);

-- Como propietario F, de otro salón: acceso cruzado
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'f2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select is(
  (select count(*)::int from public.processing_agreements),
  0,
  'el propietario de otro salón no ve las aceptaciones de C'
);
select throws_ok(
  $$ select public.accept_processing_agreement('c1000000-0000-4000-8000-00000000000c', '2026-12-01') $$,
  '42501',
  'not allowed',
  'el propietario de otro salón no acepta por C'
);

-- Sin sesión
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok(
  $$ select count(*) from public.processing_agreements $$,
  '42501',
  null,
  'anon no lee las aceptaciones'
);
reset role;

-- Borrado de clientes inactivos (como postgres, igual que el workflow diario)
insert into public.clients (id, salon_id, name, phone, created_at)
values
  -- Viejo, con su última cita hace 25 meses: se borra.
  ('c7000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000c', 'Viejo', '+34600000101', now() - interval '30 months'),
  -- Viejo, sin ninguna cita: se borra.
  ('c7000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000c', 'Sin citas', '+34600000102', now() - interval '30 months'),
  -- Viejo, con una cita hace 3 meses: se queda.
  ('c7000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-00000000000c', 'Habitual', '+34600000103', now() - interval '30 months'),
  -- Viejo, con una cita futura: se queda.
  ('c7000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-00000000000c', 'Futuro', '+34600000104', now() - interval '30 months'),
  -- Nuevo, aún sin citas: se queda.
  ('c7000000-0000-4000-8000-000000000005', 'c1000000-0000-4000-8000-00000000000c', 'Nuevo', '+34600000105', now() - interval '1 month');

insert into public.appointments (id, salon_id, client_id, source, status, starts_at, ends_at)
values
  ('c8000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000c', 'c7000000-0000-4000-8000-000000000001', 'manual', 'completed', now() - interval '25 months', now() - interval '25 months' + interval '30 minutes'),
  ('c8000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-00000000000c', 'c7000000-0000-4000-8000-000000000003', 'manual', 'completed', now() - interval '3 months', now() - interval '3 months' + interval '30 minutes'),
  ('c8000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-00000000000c', 'c7000000-0000-4000-8000-000000000004', 'manual', 'confirmed', now() + interval '2 days', now() + interval '2 days' + interval '30 minutes');

select throws_ok(
  $$ select app.purge_inactive_clients(0) $$,
  '22023',
  'invalid retention',
  'el plazo tiene que ser de al menos un mes'
);
select is(app.purge_inactive_clients(), 2, 'borra los dos clientes sin citas en 24 meses');
select results_eq(
  $$ select name from public.clients where salon_id = 'c1000000-0000-4000-8000-00000000000c' order by name $$,
  $$ values ('Futuro'::text), ('Habitual'::text), ('Nuevo'::text) $$,
  'se quedan los que tienen citas recientes o futuras y los nuevos'
);
select is(
  (select count(*)::int from public.appointments where id = 'c8000000-0000-4000-8000-000000000001'),
  0,
  'con el cliente se borra su historial de citas'
);

-- Los salones de la demo se restablecen sin create_salon: llevan su aceptación.
update app.environment set test_mode = true;
select app.demo_reset();
select is(
  (select count(*)::int from public.processing_agreements p
   where p.salon_id = any (app.demo_fixed_salon_ids()) and p.version = '2026-12-01'),
  2,
  'los dos salones demo tienen el contrato aceptado tras restablecerse'
);
select ok(
  not has_function_privilege('authenticated', 'app.demo_owner_accepts_agreement()', 'execute'),
  'authenticated no ejecuta el disparador de la demo'
);

select * from finish();
rollback;
