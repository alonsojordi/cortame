-- Demo por rol (ADR 0012): datos de demostración que se restablecen y cuentas demo.
-- - Nadie con anon, authenticated ni service_role restablece la demo ni lee las cuentas demo.
-- - Sin modo prueba (producción), la demo no se restablece ni se anuncia.
-- - El restablecimiento borra lo que haya hecho el gestor demo, pero nunca un salón con
--   alguien real, y quita la MFA que alguien haya activado en la cuenta compartida.
-- - El gestor demo solo ve sus salones demo (acceso cruzado).
begin;

select plan(33);

-- Estructura y permisos
select has_table('app', 'demo_accounts', 'existe app.demo_accounts');
select ok(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'app.demo_accounts'::regclass),
  'app.demo_accounts tiene RLS activada'
);
select ok(not has_table_privilege('authenticated', 'app.demo_accounts', 'select'), 'authenticated no lee las cuentas demo');
select ok(not has_table_privilege('anon', 'app.demo_accounts', 'select'), 'anon no lee las cuentas demo');
select ok(not has_function_privilege('authenticated', 'app.demo_reset()', 'execute'), 'authenticated no restablece la demo');
select ok(not has_function_privilege('anon', 'app.demo_reset()', 'execute'), 'anon no restablece la demo');
select ok(not has_function_privilege('service_role', 'app.demo_reset()', 'execute'), 'service_role no restablece la demo');
select ok(not has_function_privilege('anon', 'public.demo_directory()', 'execute'), 'anon no lee el directorio demo');
select ok(not has_function_privilege('authenticated', 'public.demo_directory()', 'execute'), 'authenticated no lee el directorio demo');
select hasnt_function('public', 'demo_salon_ids', 'ya no existe la lista de salones para una administración demo');
select ok(
  (select bool_and(p.prosecdef and 'search_path=""' = any (p.proconfig)) from pg_catalog.pg_proc p
   where p.oid in ('app.demo_reset()'::regprocedure, 'app.is_demo_salon(uuid)'::regprocedure,
                   'public.is_demo_salon(uuid)'::regprocedure, 'public.demo_account_kind()'::regprocedure,
                   'public.demo_directory()'::regprocedure)),
  'las funciones de la demo son security definer con search_path vacío'
);

-- Datos: R es una cuenta real con su salón. El gestor demo crea otro salón y alguien entra
-- en el salón de R como gestor demo (no debería pasar, pero el restablecimiento no lo borra).
update app.environment set test_mode = true;
select app.demo_reset();

insert into auth.users (id, email, aud, role)
values ('cccc0000-0000-4000-8000-00000000000c', 'r@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug)
values
  ('c1000000-0000-4000-8000-00000000000c', 'Salón real', 'salon-real-demo'),
  ('c2000000-0000-4000-8000-00000000000c', 'Salón del gestor demo', 'salon-gestor-demo');
insert into public.memberships (salon_id, user_id, role)
values
  ('c1000000-0000-4000-8000-00000000000c', 'cccc0000-0000-4000-8000-00000000000c', 'owner'),
  ('c1000000-0000-4000-8000-00000000000c', 'de000000-0000-4000-8000-0000000000a1', 'staff'),
  ('c2000000-0000-4000-8000-00000000000c', 'de000000-0000-4000-8000-0000000000a1', 'owner');
-- Alguien activa la MFA en la cuenta compartida.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('c0c0c0c0-0000-4000-8000-0000000000c0', 'de000000-0000-4000-8000-0000000000a1', 'totp', 'verified', now(), now());

select ok(public.is_demo_salon('de5a0000-0000-4000-8000-000000000001'), 'la barbería demo es demo');
select ok(public.is_demo_salon('c2000000-0000-4000-8000-00000000000c'), 'un salón con solo cuentas demo es demo');
select ok(not public.is_demo_salon('c1000000-0000-4000-8000-00000000000c'), 'un salón con alguien real no es demo');

-- Acceso cruzado: el gestor demo ve sus salones y no el de R (es staff, ve solo ese salón).
set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'de000000-0000-4000-8000-0000000000a1', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select is(public.demo_account_kind(), 'manager', 'la sesión del gestor demo se reconoce');
select is(
  (select count(*)::integer from public.clients c where c.salon_id = 'c1000000-0000-4000-8000-00000000000c'),
  0,
  'el gestor demo no ve clientes de otros salones'
);
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'cccc0000-0000-4000-8000-00000000000c', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select is(public.demo_account_kind(), null, 'una cuenta real no es demo');
select is(
  (select count(*)::integer from public.salons s
   where s.id in ('de5a0000-0000-4000-8000-000000000001', 'de5a0000-0000-4000-8000-000000000002')),
  0,
  'una cuenta real no ve los salones demo'
);
reset role;

-- Restablecer
select app.demo_reset();
select ok(exists (select 1 from public.salons where id = 'c1000000-0000-4000-8000-00000000000c'), 'el salón con alguien real sigue');
select ok(not exists (select 1 from public.salons where id = 'c2000000-0000-4000-8000-00000000000c'), 'lo creado por el gestor demo se borra');
select ok(
  not exists (select 1 from public.memberships where salon_id = 'c1000000-0000-4000-8000-00000000000c' and user_id = 'de000000-0000-4000-8000-0000000000a1'),
  'el gestor demo ya no tiene acceso al salón real'
);
select ok(
  not exists (select 1 from auth.mfa_factors where user_id = 'de000000-0000-4000-8000-0000000000a1'),
  'la MFA activada en la cuenta compartida se quita'
);
select is(
  (select count(*)::integer from public.salons where id = any (app.demo_fixed_salon_ids())),
  2,
  'vuelven las dos peluquerías demo'
);
select is(
  (select count(*)::integer from public.staff where salon_id = any (app.demo_fixed_salon_ids())),
  6,
  'con tres profesionales cada una'
);
select ok(
  (select count(*) from public.services where salon_id = 'de5a0000-0000-4000-8000-000000000002') >= 5,
  'con servicios'
);
select ok(
  exists (select 1 from public.appointments a where a.salon_id = 'de5a0000-0000-4000-8000-000000000001' and a.starts_at > now()),
  'con citas en los próximos días'
);
select ok(
  not exists (select 1 from public.clients c where c.salon_id = any (app.demo_fixed_salon_ids()) and c.email is not null),
  'los clientes demo no tienen correo'
);
select is(
  (select pg_catalog.jsonb_array_length(public.demo_directory() -> 'salons')),
  2,
  'el directorio demo anuncia las dos peluquerías'
);

-- La cuenta de prueba test/test (ADR 0017): una sola cuenta demo, con la contraseña "test"
-- guardada con bcrypt, y ninguna cuenta de administración demo.
select is((select count(*)::integer from app.demo_accounts), 1, 'hay una sola cuenta demo');
select ok(
  (select u.encrypted_password = extensions.crypt('test', u.encrypted_password)
   from auth.users u where u.email = 'test@example.com'),
  'la cuenta test@example.com tiene la contraseña "test"'
);
select ok(not exists (select 1 from auth.users where email = 'demo-admin@example.com'), 'no hay administrador demo');

-- Sin modo prueba (producción): no se restablece ni se anuncia.
update app.environment set test_mode = false;
select throws_ok($$ select app.demo_reset() $$, '42501', 'demo only in test mode', 'sin modo prueba no se restablece');
select is(public.demo_directory(), null, 'sin modo prueba no hay directorio demo');

select * from finish();
rollback;
