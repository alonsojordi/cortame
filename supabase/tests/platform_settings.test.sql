-- Ajustes de la plataforma (ADR 0030): solo service_role los cambia; todos pueden leerlos.
begin;

select plan(12);

select has_table('app', 'platform_settings', 'existe app.platform_settings');
select ok(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'app.platform_settings'::regclass),
  'app.platform_settings tiene RLS activada'
);
select ok(not has_table_privilege('authenticated', 'app.platform_settings', 'select'), 'authenticated no lee la tabla');
select ok(not has_table_privilege('authenticated', 'app.platform_settings', 'update'), 'authenticated no escribe la tabla');
select ok(not has_table_privilege('anon', 'app.platform_settings', 'select'), 'anon no lee la tabla');
select ok(not has_table_privilege('anon', 'app.platform_settings', 'update'), 'anon no escribe la tabla');
select throws_ok(
  $$ insert into app.platform_settings (id) values (false) $$,
  '23514', null, 'solo admite una fila'
);
select ok(
  not has_function_privilege('anon', 'public.set_platform_settings(boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.set_platform_settings(boolean)', 'execute')
  and has_function_privilege('service_role', 'public.set_platform_settings(boolean)', 'execute'),
  'solo service_role puede cambiar los ajustes'
);
select ok(
  (select bool_and(p.prosecdef and 'search_path=""' = any (p.proconfig)) from pg_catalog.pg_proc p
   where p.oid in ('public.get_platform_settings()'::regprocedure, 'public.set_platform_settings(boolean)'::regprocedure)),
  'las funciones son security definer con search_path vacío'
);

-- Un usuario normal puede leer, pero no cambiar.
set local role anon;
select is((select whatsapp_reminders from public.get_platform_settings()), true, 'anon lee el valor por defecto (activado)');
select throws_ok(
  $$ select public.set_platform_settings(false) $$,
  '42501', null, 'anon no puede cambiar los ajustes'
);
reset role;

set local role service_role;
select public.set_platform_settings(false);
reset role;
select is((select whatsapp_reminders from app.platform_settings), false, 'service_role cambia el ajuste');

select * from finish();
rollback;
