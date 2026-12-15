-- Primeros pasos (RF-47): solo el propietario con MFA marca los pasos de su salón.
begin;

select plan(10);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-0000000000e1', 'pa@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-0000000000e2', 'pb@test.local', 'authenticated', 'authenticated'),
  ('c3333333-0000-4000-8000-0000000000e3', 'pc@test.local', 'authenticated', 'authenticated');

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a1a1a1a1-0000-4000-8000-0000000000e4', 'a1111111-0000-4000-8000-0000000000e1', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000ea', 'Pasos A', 'pasos-a'),
  ('b2000000-0000-4000-8000-0000000000eb', 'Pasos B', 'pasos-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000ea', 'a1111111-0000-4000-8000-0000000000e1', 'owner'),
  ('b2000000-0000-4000-8000-0000000000eb', 'b2222222-0000-4000-8000-0000000000e2', 'owner'),
  ('a1000000-0000-4000-8000-0000000000ea', 'c3333333-0000-4000-8000-0000000000e3', 'staff');

select is(
  (select setup_shared_at from public.salons where id = 'a1000000-0000-4000-8000-0000000000ea'),
  null::timestamptz,
  'un salón nuevo no tiene ningún paso marcado'
);

set local role authenticated;

-- Owner de A con MFA verificada
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000e1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.mark_setup_step('a1000000-0000-4000-8000-0000000000ea', 'shared') $$,
  'el owner marca «compartido»'
);
select isnt(
  (select setup_shared_at from public.salons where id = 'a1000000-0000-4000-8000-0000000000ea'),
  null::timestamptz,
  'el paso queda guardado en el salón'
);
select is(
  (select setup_hours_at from public.salons where id = 'a1000000-0000-4000-8000-0000000000ea'),
  null::timestamptz,
  'marcar un paso no marca los demás'
);
select throws_ok(
  $$ select public.mark_setup_step('a1000000-0000-4000-8000-0000000000ea', 'otro') $$,
  '22023', null, 'un paso desconocido se rechaza'
);

-- Owner de B: no toca el salón de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-0000000000e2', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.mark_setup_step('a1000000-0000-4000-8000-0000000000ea', 'dismiss') $$,
  'el owner de B no da error, pero...'
);

-- Staff de A y owner de A sin MFA verificada en esta sesión
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-0000000000e3', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.mark_setup_step('a1000000-0000-4000-8000-0000000000ea', 'solo') $$,
  'el profesional no da error, pero...'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-0000000000e3', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.mark_setup_step('a1000000-0000-4000-8000-0000000000ea', 'dismiss') $$,
  'el profesional con MFA tampoco da error, pero...'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000e1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.mark_setup_step('a1000000-0000-4000-8000-0000000000ea', 'hours') $$,
  'el owner sin MFA verificada no da error, pero...'
);

reset role;
select is(
  (select count(*)::int from public.salons
   where id = 'a1000000-0000-4000-8000-0000000000ea'
     and (setup_dismissed_at is not null or setup_solo_at is not null or setup_hours_at is not null)),
  0,
  '...ninguno de ellos cambió nada en el salón de A'
);

select * from finish();
rollback;
