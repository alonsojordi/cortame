-- MFA obligatoria para propietarios (RNF-01): sin aal2, un owner no puede
-- escribir en su salón ni gestionar el equipo; con aal2, sí.
begin;

select plan(7);

insert into auth.users (id, email, aud, role)
values
  ('ffffffff-0000-4000-8000-000000000006', 'f@test.local', 'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-000000000009', 'g@test.local', 'authenticated', 'authenticated');

insert into public.salons (id, name, slug)
values ('f0000000-0000-4000-8000-00000000000f', 'Salón F', 'salon-f');

insert into public.memberships (salon_id, user_id, role)
values ('f0000000-0000-4000-8000-00000000000f', 'ffffffff-0000-4000-8000-000000000006', 'owner');

set local role authenticated;

-- Owner con sesión aal1 (solo enlace mágico)
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'ffffffff-0000-4000-8000-000000000006', 'role', 'authenticated', 'aal', 'aal1')::text,
  true
);

select ok(not app.is_aal2(), 'is_aal2 es false con aal1');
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

select ok(app.is_aal2(), 'is_aal2 es true con aal2');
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

reset role;
select * from finish();
rollback;
