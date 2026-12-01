-- Alta de salón (RF-02, RF-04): crea salón + owner a la vez, valida la entrada,
-- respeta el límite por propietario y no deja otra vía de alta.
begin;

select plan(17);

insert into auth.users (id, email, aud, role)
values
  ('dddddddd-0000-4000-8000-000000000004', 'd@test.local', 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'e@test.local', 'authenticated', 'authenticated');

-- D tiene la verificación en dos pasos activada; E aún no (ADR 0007).
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('d0d0d0d0-0000-4000-8000-0000000000d0', 'dddddddd-0000-4000-8000-000000000004', 'totp', 'verified', now(), now());

-- Permisos de la función
select ok(
  not has_function_privilege('anon', 'public.create_salon(text, text, text, text, text, text, text)', 'execute'),
  'anon no puede ejecutar create_salon'
);
select ok(
  has_function_privilege('authenticated', 'public.create_salon(text, text, text, text, text, text, text)', 'execute'),
  'authenticated puede ejecutar create_salon'
);
select is(
  (select p.prosecdef from pg_catalog.pg_proc p where p.oid = 'public.create_salon(text, text, text, text, text, text, text)'::regprocedure),
  true,
  'create_salon es security definer'
);
select ok(
  (select 'search_path=""' = any (p.proconfig) from pg_catalog.pg_proc p
   where p.oid = 'public.create_salon(text, text, text, text, text, text, text)'::regprocedure),
  'create_salon fija search_path vacío'
);

-- Como usuario D
set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'dddddddd-0000-4000-8000-000000000004', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);

select lives_ok(
  $$ select public.create_salon('Barbería D', 'barberia-d', 'Europe/Madrid', 'ca', '+34600111222', 'Carrer Major 1', p_agreement_version => '2026-12-01') $$,
  'un usuario con sesión crea su salón'
);
select is(
  (select role::text from public.memberships m join public.salons s on s.id = m.salon_id where s.slug = 'barberia-d'),
  'owner',
  'quien lo crea queda como owner'
);
select is(
  (select default_locale from public.salons where slug = 'barberia-d'),
  'ca',
  'guarda el idioma por defecto'
);
select throws_ok(
  $$ select public.create_salon('Segundo sin MFA', 'segundo-d', p_agreement_version => '2026-12-01') $$,
  '42501',
  'mfa required',
  'quien ya es owner y activó la MFA necesita aal2 para crear otro salón (RNF-01)'
);

-- D verifica el segundo factor
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'dddddddd-0000-4000-8000-000000000004', 'role', 'authenticated', 'aal', 'aal2')::text,
  true
);

select throws_ok(
  $$ select public.create_salon('Otra', 'barberia-d', p_agreement_version => '2026-12-01') $$,
  '23505',
  null,
  'el slug es único'
);
select throws_ok(
  $$ select public.create_salon('Otra', 'otra-d', 'Marte/Olympus', p_agreement_version => '2026-12-01') $$,
  '22023',
  'invalid time zone',
  'rechaza zonas horarias inexistentes'
);
select throws_ok(
  $$ select public.create_salon('Otra', 'otra-d', 'Europe/Madrid', 'fr', p_agreement_version => '2026-12-01') $$,
  '23514',
  null,
  'rechaza idiomas no admitidos'
);
select throws_ok(
  $$ insert into public.salons (name, slug) values ('Directo', 'directo') $$,
  '42501',
  null,
  'no se puede insertar un salón sin pasar por create_salon'
);

-- Límite de salones por propietario (5)
select public.create_salon('D2', 'salon-d2', p_agreement_version => '2026-12-01');
select public.create_salon('D3', 'salon-d3', p_agreement_version => '2026-12-01');
select public.create_salon('D4', 'salon-d4', p_agreement_version => '2026-12-01');
select public.create_salon('D5', 'salon-d5', p_agreement_version => '2026-12-01');
select throws_ok(
  $$ select public.create_salon('D6', 'salon-d6', p_agreement_version => '2026-12-01') $$,
  'P0001',
  'owned salon limit reached',
  'no se pueden tener más de 5 salones como owner'
);

-- Como usuario E: no ve los salones de D
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'eeeeeeee-0000-4000-8000-000000000005', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select lives_ok(
  $$ select public.create_salon('Salón E1', 'salon-e1', p_agreement_version => '2026-12-01') $$,
  'E crea su primer salón con aal1'
);
select lives_ok(
  $$ select public.create_salon('Salón E2', 'salon-e2', p_agreement_version => '2026-12-01') $$,
  'sin MFA activada, E crea otro salón con aal1 (MFA aplazada, ADR 0007)'
);
select is((select count(*)::int from public.salons where slug like '%d%'), 0, 'otro usuario no ve los salones de D');

-- Sin sesión
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
select throws_ok(
  $$ select public.create_salon('Anon', 'anon-salon', p_agreement_version => '2026-12-01') $$,
  '42501',
  null,
  'sin sesión no se puede crear un salón'
);
reset role;

select * from finish();
rollback;
