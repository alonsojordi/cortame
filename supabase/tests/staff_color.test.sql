-- Color del profesional en la agenda (RF-20): solo el owner con MFA lo cambia, dentro de su
-- salón, y solo con un valor de la paleta (0 a 5).
begin;

select plan(7);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000011', 'ca@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000022', 'cb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-000000000033', 'cc@test.local', 'authenticated', 'authenticated');

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000a2', 'a1111111-0000-4000-8000-000000000011', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000aa', 'Color A', 'color-a'),
  ('b2000000-0000-4000-8000-0000000000bb', 'Color B', 'color-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000aa', 'a1111111-0000-4000-8000-000000000011', 'owner'),
  ('b2000000-0000-4000-8000-0000000000bb', 'b2222222-0000-4000-8000-000000000022', 'owner'),
  ('a1000000-0000-4000-8000-0000000000aa', 'c3333333-0000-4000-8000-000000000033', 'staff');

insert into public.staff (id, salon_id, name)
values ('a4000000-0000-4000-8000-0000000000a1', 'a1000000-0000-4000-8000-0000000000aa', 'Toni');

select is(
  (select color from public.staff where id = 'a4000000-0000-4000-8000-0000000000a1'),
  null::smallint,
  'por defecto el color es automático (null)'
);

set local role authenticated;

-- Owner A con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000011', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.save_staff_color('a1000000-0000-4000-8000-0000000000aa', 'a4000000-0000-4000-8000-0000000000a1', 3::smallint) $$,
  'el owner con MFA cambia el color de un profesional'
);
select is(
  (select color from public.staff where id = 'a4000000-0000-4000-8000-0000000000a1'),
  3::smallint,
  'el color queda guardado'
);
select throws_ok(
  $$ select public.save_staff_color('a1000000-0000-4000-8000-0000000000aa', 'a4000000-0000-4000-8000-0000000000a1', 6::smallint) $$,
  '23514', null, 'un color fuera de la paleta se rechaza'
);

-- Owner de B: el salón de A no es suyo
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000022', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.save_staff_color('a1000000-0000-4000-8000-0000000000aa', 'a4000000-0000-4000-8000-0000000000a1', 1::smallint) $$,
  '42501', null, 'el owner de B no cambia colores en el salón de A'
);

-- Staff de A: ve, pero no cambia
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-000000000033', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.save_staff_color('a1000000-0000-4000-8000-0000000000aa', 'a4000000-0000-4000-8000-0000000000a1', 1::smallint) $$,
  '42501', null, 'un profesional no cambia colores'
);

-- Owner A con la MFA activada pero sin verificarla en esta sesión (aal1)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000011', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.save_staff_color('a1000000-0000-4000-8000-0000000000aa', 'a4000000-0000-4000-8000-0000000000a1', 1::smallint) $$,
  '42501', null, 'sin verificar la MFA en esta sesión, el owner no cambia colores'
);

reset role;
select * from finish();
rollback;
