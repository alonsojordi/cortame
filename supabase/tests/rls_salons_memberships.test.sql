-- Aislamiento entre salones: un usuario del salón A no puede leer ni escribir
-- nada del salón B, y los roles sin permiso no pueden escribir en su salón.
-- Requisitos: RNF-10, RNF-11, RNF-12.
begin;

select plan(20);

-- ---------------------------------------------------------------------------
-- Datos (como postgres, sin RLS)
-- ---------------------------------------------------------------------------
-- Usuario A: owner del salón A. Usuario B: owner del salón B. Usuario C: staff de A.
insert into auth.users (id, email, aud, role)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a@test.local', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'b@test.local', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'c@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug)
values
  ('a0000000-0000-4000-8000-00000000000a', 'Salón A', 'salon-a'),
  ('b0000000-0000-4000-8000-00000000000b', 'Salón B', 'salon-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'owner'),
  ('b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000002', 'owner'),
  ('a0000000-0000-4000-8000-00000000000a', 'cccccccc-0000-4000-8000-000000000003', 'staff');

-- ---------------------------------------------------------------------------
-- Estructura
-- ---------------------------------------------------------------------------
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.salons'::regclass),
  'RLS activada en public.salons'
);
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.memberships'::regclass),
  'RLS activada en public.memberships'
);
select ok(
  not has_function_privilege('anon', 'app.has_role(uuid, public.membership_role[])', 'execute'),
  'anon no puede ejecutar app.has_role'
);
select ok(
  has_function_privilege('authenticated', 'app.has_role(uuid, public.membership_role[])', 'execute'),
  'authenticated puede ejecutar app.has_role'
);

-- ---------------------------------------------------------------------------
-- Usuario A (owner de A)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text,
  true
);

select results_eq(
  'select slug from public.salons order by slug',
  array['salon-a'],
  'A solo ve su salón'
);
select is(
  (select count(*)::int from public.memberships
   where salon_id = 'b0000000-0000-4000-8000-00000000000b'),
  0,
  'A no ve memberships del salón B'
);
select is(
  (select count(*)::int from public.memberships),
  2,
  'A ve las 2 memberships de su salón'
);

-- Update sobre B: RLS lo filtra, 0 filas afectadas (se comprueba abajo como postgres).
update public.salons set name = 'Hackeado' where id = 'b0000000-0000-4000-8000-00000000000b';

select throws_ok(
  $$insert into public.memberships (salon_id, user_id, role)
    values ('b0000000-0000-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-000000000001', 'owner')$$,
  '42501',
  null,
  'A no puede insertar una membership en el salón B'
);

select throws_ok(
  $$update public.memberships set salon_id = 'b0000000-0000-4000-8000-00000000000b'
    where user_id = 'cccccccc-0000-4000-8000-000000000003'$$,
  '42501',
  null,
  'A no puede mover una membership de su salón al salón B'
);

select lives_ok(
  $$update public.salons set name = 'Salón A renovado' where id = 'a0000000-0000-4000-8000-00000000000a'$$,
  'A (owner) puede actualizar su salón'
);
select is(
  (select name from public.salons where id = 'a0000000-0000-4000-8000-00000000000a'),
  'Salón A renovado',
  'el cambio de A en su salón se aplica'
);

-- Borrado en B: RLS lo filtra, 0 filas.
delete from public.memberships where salon_id = 'b0000000-0000-4000-8000-00000000000b';

-- ---------------------------------------------------------------------------
-- Usuario C (staff de A)
-- ---------------------------------------------------------------------------
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text,
  true
);

select results_eq(
  'select slug from public.salons order by slug',
  array['salon-a'],
  'C (staff) ve su salón'
);

update public.salons set name = 'Cambio de staff' where id = 'a0000000-0000-4000-8000-00000000000a';

select throws_ok(
  $$insert into public.memberships (salon_id, user_id, role)
    values ('a0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-000000000002', 'staff')$$,
  '42501',
  null,
  'C (staff) no puede insertar memberships'
);

-- C intenta ascenderse a owner: RLS filtra el update (0 filas).
update public.memberships set role = 'owner'
where user_id = 'cccccccc-0000-4000-8000-000000000003';

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

select throws_ok(
  'select * from public.salons',
  '42501',
  null,
  'anon no puede leer salons'
);
select throws_ok(
  'select * from public.memberships',
  '42501',
  null,
  'anon no puede leer memberships'
);

-- ---------------------------------------------------------------------------
-- Comprobaciones finales como postgres (sin RLS)
-- ---------------------------------------------------------------------------
reset role;

select is(
  (select name from public.salons where id = 'b0000000-0000-4000-8000-00000000000b'),
  'Salón B',
  'el update de A sobre el salón B no cambió nada'
);
select is(
  (select name from public.salons where id = 'a0000000-0000-4000-8000-00000000000a'),
  'Salón A renovado',
  'el update de C (staff) sobre el salón A no cambió nada'
);
select is(
  (select count(*)::int from public.memberships where salon_id = 'b0000000-0000-4000-8000-00000000000b'),
  1,
  'el delete de A sobre memberships de B no borró nada'
);
select is(
  (select role::text from public.memberships where user_id = 'cccccccc-0000-4000-8000-000000000003'),
  'staff',
  'C no pudo ascenderse a owner'
);
select is(
  (select count(*)::int from public.memberships
   where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  1,
  'A sigue teniendo una sola membership'
);

select * from finish();
rollback;
