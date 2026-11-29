-- MFA de propietarios (RNF-01, ADR 0007): un owner que ha activado la MFA no puede
-- escribir en su salón ni gestionar el equipo sin aal2; con aal2, sí. Un owner que aún
-- no la ha activado puede usar su salón con aal1.
begin;

select plan(11);

insert into auth.users (id, email, aud, role)
values
  ('ffffffff-0000-4000-8000-000000000006', 'f@test.local', 'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-000000000009', 'g@test.local', 'authenticated', 'authenticated'),
  ('88888888-0000-4000-8000-000000000008', 'h@test.local', 'authenticated', 'authenticated');

-- F ha activado la MFA; H todavía no.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('f0f0f0f0-0000-4000-8000-0000000000f0', 'ffffffff-0000-4000-8000-000000000006', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug)
values
  ('f0000000-0000-4000-8000-00000000000f', 'Salón F', 'salon-f'),
  ('80000000-0000-4000-8000-000000000008', 'Salón H', 'salon-h');

insert into public.memberships (salon_id, user_id, role)
values
  ('f0000000-0000-4000-8000-00000000000f', 'ffffffff-0000-4000-8000-000000000006', 'owner'),
  ('80000000-0000-4000-8000-000000000008', '88888888-0000-4000-8000-000000000008', 'owner');

select ok(
  (select p.prosecdef and 'search_path=""' = any (p.proconfig) from pg_catalog.pg_proc p
   where p.oid = 'app.owner_mfa_ok()'::regprocedure),
  'owner_mfa_ok es security definer con search_path vacío'
);

set local role authenticated;

-- Owner con la MFA activada y sesión aal1 (solo enlace mágico)
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'ffffffff-0000-4000-8000-000000000006', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);

select ok(not app.owner_mfa_ok(), 'owner_mfa_ok es false con aal1 si la MFA está activada');
select is(
  (select count(*)::int from public.salons where id = 'f0000000-0000-4000-8000-00000000000f'),
  1,
  'con aal1 el owner puede ver su salón (para poder llegar a la verificación)'
);
update public.salons set name = 'Cambiado sin MFA' where id = 'f0000000-0000-4000-8000-00000000000f';
select is(
  (select name from public.salons where id = 'f0000000-0000-4000-8000-00000000000f'),
  'Salón F',
  'con aal1 el owner no puede editar el salón'
);
select throws_ok(
  $$ insert into public.memberships (salon_id, user_id, role)
     values ('f0000000-0000-4000-8000-00000000000f', '99999999-0000-4000-8000-000000000009', 'staff') $$,
  '42501',
  null,
  'con aal1 el owner no puede añadir personas al equipo'
);

-- El mismo owner tras verificar el segundo factor (aal2)
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'ffffffff-0000-4000-8000-000000000006', 'role', 'authenticated', 'aal', 'aal2')::text,
  true
);

select ok(app.owner_mfa_ok(), 'owner_mfa_ok es true con aal2');
update public.salons set name = 'Cambiado con MFA' where id = 'f0000000-0000-4000-8000-00000000000f';
select is(
  (select name from public.salons where id = 'f0000000-0000-4000-8000-00000000000f'),
  'Cambiado con MFA',
  'con aal2 el owner edita el salón'
);
select lives_ok(
  $$ insert into public.memberships (salon_id, user_id, role)
     values ('f0000000-0000-4000-8000-00000000000f', '99999999-0000-4000-8000-000000000009', 'staff') $$,
  'con aal2 el owner añade personas al equipo'
);

-- Owner que aún no ha activado la MFA, con sesión aal1
select set_config(
  'request.jwt.claims',
  json_build_object('sub', '88888888-0000-4000-8000-000000000008', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);
select ok(app.owner_mfa_ok(), 'owner_mfa_ok es true con aal1 si la MFA no está activada');
update public.salons set name = 'Cambiado por H' where id = '80000000-0000-4000-8000-000000000008';
select is(
  (select name from public.salons where id = '80000000-0000-4000-8000-000000000008'),
  'Cambiado por H',
  'sin MFA activada, el owner edita su salón con aal1'
);
update public.salons set name = 'Intruso' where id = 'f0000000-0000-4000-8000-00000000000f';
reset role;
select is(
  (select name from public.salons where id = 'f0000000-0000-4000-8000-00000000000f'),
  'Cambiado con MFA',
  'sin MFA, el owner sigue sin poder tocar un salón ajeno'
);

select * from finish();
rollback;
