-- Modo prueba por entorno y MFA obligatoria desde la primera cita (ADR 0010, RNF-01, RNF-35).
-- - Nadie con anon o authenticated lee ni cambia app.environment.
-- - Con el modo apagado, un owner sin MFA escribe en su salón hasta que este tiene una cita.
--   Desde entonces, sin aal2 no escribe.
-- - Con el modo encendido, sigue pudiendo aplazarla (ADR 0007).
-- - Con la MFA activada, se exige siempre aal2, en los dos modos.
begin;

select plan(24);

-- Estructura y permisos
select has_table('app', 'environment', 'existe app.environment');
select col_default_is('app', 'environment', 'test_mode', 'false', 'el modo prueba está apagado por defecto');
select ok(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'app.environment'::regclass),
  'app.environment tiene RLS activada'
);
select ok(not has_table_privilege('authenticated', 'app.environment', 'select'), 'authenticated no puede leer app.environment');
select ok(not has_table_privilege('authenticated', 'app.environment', 'update'), 'authenticated no puede cambiar app.environment');
select ok(not has_table_privilege('anon', 'app.environment', 'select'), 'anon no puede leer app.environment');
select ok(not has_table_privilege('anon', 'app.environment', 'update'), 'anon no puede cambiar app.environment');
select ok(
  not has_function_privilege('anon', 'public.is_test_mode()', 'execute'),
  'anon no puede consultar el modo de la base de datos'
);
select throws_ok(
  $$ insert into app.environment (id, test_mode) values (false, true) $$,
  '23514',
  null,
  'app.environment solo admite una fila'
);
select ok(
  (select bool_and(p.prosecdef and 'search_path=""' = any (p.proconfig)) from pg_catalog.pg_proc p
   where p.oid in ('app.test_mode()'::regprocedure, 'app.owner_has_appointments()'::regprocedure,
                   'public.is_test_mode()'::regprocedure, 'public.owner_has_appointments()'::regprocedure)),
  'las funciones del modo prueba son security definer con search_path vacío'
);

-- Datos: J sin MFA (salón J) y K con la MFA activada (salón K).
insert into auth.users (id, email, aud, role)
values
  ('aaaa0000-0000-4000-8000-00000000000a', 'j@test.local', 'authenticated', 'authenticated'),
  ('bbbb0000-0000-4000-8000-00000000000b', 'k@test.local', 'authenticated', 'authenticated');

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('b0b0b0b0-0000-4000-8000-0000000000b0', 'bbbb0000-0000-4000-8000-00000000000b', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Salón J', 'salon-j-modo'),
  ('b1000000-0000-4000-8000-00000000000b', 'Salón K', 'salon-k-modo');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'aaaa0000-0000-4000-8000-00000000000a', 'owner'),
  ('b1000000-0000-4000-8000-00000000000b', 'bbbb0000-0000-4000-8000-00000000000b', 'owner');

-- Modo apagado (lo que tendrá producción). El entorno local lo enciende en el seed.
update app.environment set test_mode = false;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'aaaa0000-0000-4000-8000-00000000000a', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);

select ok(not public.is_test_mode(), 'la web ve el modo apagado');
select ok(not public.owner_has_appointments(), 'el salón J aún no tiene citas');
select ok(app.owner_mfa_ok(), 'modo apagado y sin citas: la MFA se puede aplazar');
update public.salons set name = 'J antes de la cita' where id = 'a1000000-0000-4000-8000-00000000000a';
select is(
  (select name from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  'J antes de la cita',
  'modo apagado y sin citas: el owner sin MFA edita su salón'
);

-- Llega la primera cita al salón J.
reset role;
insert into public.clients (id, salon_id, name, phone)
values ('a2000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-00000000000a', 'Cliente J', '+34600000111');
insert into public.appointments (salon_id, client_id, source, starts_at, ends_at)
values ('a1000000-0000-4000-8000-00000000000a', 'a2000000-0000-4000-8000-00000000000a', 'manual',
        '2030-01-10 10:00+00', '2030-01-10 10:30+00');

set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'aaaa0000-0000-4000-8000-00000000000a', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select ok(public.owner_has_appointments(), 'el salón J ya tiene una cita');
select ok(not app.owner_mfa_ok(), 'modo apagado y con citas: la MFA es obligatoria');
update public.salons set name = 'J sin MFA' where id = 'a1000000-0000-4000-8000-00000000000a';
select is(
  (select name from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  'J antes de la cita',
  'modo apagado y con citas: el owner sin MFA no edita su salón'
);
select throws_ok(
  $$ select public.create_salon('Segundo J', 'segundo-j-modo', p_agreement_version => '2026-12-01') $$,
  '42501',
  'mfa required',
  'modo apagado y con citas: sin MFA no crea otro salón'
);

-- Modo encendido (staging): se puede aplazar aunque haya citas.
reset role;
update app.environment set test_mode = true;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'aaaa0000-0000-4000-8000-00000000000a', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select ok(public.is_test_mode(), 'la web ve el modo encendido');
select ok(app.owner_mfa_ok(), 'modo prueba y con citas: la MFA se puede aplazar');
update public.salons set name = 'J en modo prueba' where id = 'a1000000-0000-4000-8000-00000000000a';
select is(
  (select name from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  'J en modo prueba',
  'modo prueba y con citas: el owner sin MFA edita su salón'
);

-- Con la MFA activada, el modo prueba no la quita: aal1 no basta.
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'bbbb0000-0000-4000-8000-00000000000b', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select ok(not app.owner_mfa_ok(), 'modo prueba: con la MFA activada, aal1 no basta');
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'bbbb0000-0000-4000-8000-00000000000b', 'role', 'authenticated', 'aal', 'aal2')::text,
  true
);
select ok(app.owner_mfa_ok(), 'con la MFA activada y aal2, siempre puede');

-- Un usuario no puede encender ni apagar el modo.
select throws_ok(
  $$ update app.environment set test_mode = false $$,
  '42501',
  null,
  'authenticated no puede cambiar el modo prueba'
);

select * from finish();
rollback;
