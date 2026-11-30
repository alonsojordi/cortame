-- Invitar al equipo y quitar el acceso (RF-06, ADR 0016): aislamiento entre salones,
-- solo el email verificado acepta, nunca se quita a un owner y el acceso se pierde al momento.
begin;

select plan(34);

-- Estructura y permisos
select ok(
  (select relrowsecurity from pg_catalog.pg_class where oid = 'public.staff_invitations'::regclass),
  'RLS activada en staff_invitations'
);
select ok(not has_table_privilege('anon', 'public.staff_invitations', 'select'), 'anon no lee invitaciones');
select ok(not has_table_privilege('authenticated', 'public.staff_invitations', 'update'), 'nadie edita una invitación: se borra y se crea otra');
select ok(not has_function_privilege('anon', 'public.my_staff_invitations()', 'execute'), 'anon no consulta invitaciones');
select ok(not has_function_privilege('anon', 'public.accept_staff_invitation(uuid)', 'execute'), 'anon no acepta invitaciones');
select ok(not has_function_privilege('anon', 'public.revoke_staff_access(uuid, uuid)', 'execute'), 'anon no quita accesos');
select ok(not has_table_privilege('authenticated', 'app.staff_invitation_sends', 'select'), 'nadie lee ni toca el contador de envíos');
select ok(
  (select bool_and(p.prosecdef and 'search_path=""' = any (p.proconfig)) from pg_catalog.pg_proc p
   where p.oid in ('public.my_staff_invitations()'::regprocedure, 'public.accept_staff_invitation(uuid)'::regprocedure,
                   'public.revoke_staff_access(uuid, uuid)'::regprocedure, 'app.my_verified_email()'::regprocedure,
                   'app.staff_invitations_before_insert()'::regprocedure)),
  'las funciones de invitación son security definer con search_path vacío'
);

-- Datos: owner A (salón A, ficha Toni), owner B (salón B, ficha Marta), invitada T
-- (email verificado), X (otra persona) y U (email sin verificar).
insert into auth.users (id, email, aud, role, email_confirmed_at)
values
  ('a1111111-0000-4000-8000-0000000000e1', 'inv-a@test.local', 'authenticated', 'authenticated', now()),
  ('b2222222-0000-4000-8000-0000000000e2', 'inv-b@test.local', 'authenticated', 'authenticated', now()),
  ('c3333333-0000-4000-8000-0000000000e3', 'toni@test.local', 'authenticated', 'authenticated', now()),
  ('d4444444-0000-4000-8000-0000000000e4', 'otra@test.local', 'authenticated', 'authenticated', now()),
  ('e5555555-0000-4000-8000-0000000000e5', 'sinverificar@test.local', 'authenticated', 'authenticated', null);

insert into public.salons (id, name, slug)
values
  ('a1000000-0000-4000-8000-0000000000e1', 'Invita A', 'invita-a'),
  ('b2000000-0000-4000-8000-0000000000e2', 'Invita B', 'invita-b');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-0000000000e1', 'a1111111-0000-4000-8000-0000000000e1', 'owner'),
  ('b2000000-0000-4000-8000-0000000000e2', 'b2222222-0000-4000-8000-0000000000e2', 'owner');

insert into public.staff (id, salon_id, name)
values
  ('a7000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000e1', 'Toni'),
  ('a7000000-0000-4000-8000-0000000000e3', 'a1000000-0000-4000-8000-0000000000e1', 'Uri'),
  ('a7000000-0000-4000-8000-0000000000e4', 'a1000000-0000-4000-8000-0000000000e1', 'Vera'),
  ('a7000000-0000-4000-8000-0000000000e5', 'a1000000-0000-4000-8000-0000000000e1', 'Zoe'),
  ('a7000000-0000-4000-8000-0000000000e6', 'a1000000-0000-4000-8000-0000000000e1', 'Ona'),
  ('b7000000-0000-4000-8000-0000000000e2', 'b2000000-0000-4000-8000-0000000000e2', 'Marta');

-- La ficha de Pau es la del propio owner de A.
insert into public.staff (id, salon_id, name, user_id)
values ('a7000000-0000-4000-8000-0000000000e7', 'a1000000-0000-4000-8000-0000000000e1', 'Pau',
        'a1111111-0000-4000-8000-0000000000e1');

set local role authenticated;

-- Owner A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000e1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ insert into public.staff_invitations (id, salon_id, staff_id, email, invited_by)
     values ('a8000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000e1',
             'a7000000-0000-4000-8000-0000000000e1', 'toni@test.local', 'a1111111-0000-4000-8000-0000000000e1') $$,
  'el owner de A invita a Toni'
);
select lives_ok(
  $$ insert into public.staff_invitations (id, salon_id, staff_id, email, invited_by)
     values ('a8000000-0000-4000-8000-0000000000e3', 'a1000000-0000-4000-8000-0000000000e1',
             'a7000000-0000-4000-8000-0000000000e3', 'sinverificar@test.local', 'a1111111-0000-4000-8000-0000000000e1') $$,
  'el owner de A invita a Uri a un email aún sin verificar'
);
-- Vera: invitación que intenta no caducar nunca. Zoe: el owner se invita a sí mismo.
insert into public.staff_invitations (id, salon_id, staff_id, email, invited_by, expires_at)
values ('a8000000-0000-4000-8000-0000000000e4', 'a1000000-0000-4000-8000-0000000000e1',
        'a7000000-0000-4000-8000-0000000000e4', 'otra@test.local', 'a1111111-0000-4000-8000-0000000000e1', '2099-01-01');
insert into public.staff_invitations (id, salon_id, staff_id, email, invited_by)
values ('a8000000-0000-4000-8000-0000000000e5', 'a1000000-0000-4000-8000-0000000000e1',
        'a7000000-0000-4000-8000-0000000000e5', 'inv-a@test.local', 'a1111111-0000-4000-8000-0000000000e1');
select throws_ok(
  $$ insert into public.staff_invitations (salon_id, staff_id, email, invited_by)
     values ('b2000000-0000-4000-8000-0000000000e2', 'b7000000-0000-4000-8000-0000000000e2', 'x@test.local', 'a1111111-0000-4000-8000-0000000000e1') $$,
  '42501', null, 'el owner de A no invita al equipo de B'
);
select throws_ok(
  $$ insert into public.staff_invitations (salon_id, staff_id, email, invited_by)
     values ('a1000000-0000-4000-8000-0000000000e1', 'b7000000-0000-4000-8000-0000000000e2', 'x@test.local', 'a1111111-0000-4000-8000-0000000000e1') $$,
  '23503', null, 'no se puede invitar a una ficha de otro salón'
);
select throws_ok(
  $$ insert into public.staff_invitations (salon_id, staff_id, email, invited_by)
     values ('a1000000-0000-4000-8000-0000000000e1', 'a7000000-0000-4000-8000-0000000000e1', 'Mayus@test.local', 'a1111111-0000-4000-8000-0000000000e1') $$,
  '23514', null, 'el email se guarda en minúsculas'
);

reset role;
select ok(
  (select expires_at <= pg_catalog.now() + interval '7 days' from public.staff_invitations
   where id = 'a8000000-0000-4000-8000-0000000000e4'),
  'la caducidad la fija la base de datos: como mucho 7 días'
);
-- La invitación de Vera caduca.
update public.staff_invitations
set created_at = pg_catalog.now() - interval '8 days', expires_at = pg_catalog.now() - interval '1 day'
where id = 'a8000000-0000-4000-8000-0000000000e4';
set local role authenticated;

-- Owner B no ve las invitaciones de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-0000000000e2', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select pg_catalog.count(*)::int from public.staff_invitations), 0, 'B no ve las invitaciones de A');
delete from public.staff_invitations;
select throws_ok(
  $$ select public.revoke_staff_access('a1000000-0000-4000-8000-0000000000e1', 'a7000000-0000-4000-8000-0000000000e1') $$,
  '42501', null, 'B no quita accesos en A'
);

-- Otra persona no ve ni acepta la invitación de Toni
select set_config('request.jwt.claims', json_build_object(
  'sub', 'd4444444-0000-4000-8000-0000000000e4', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select pg_catalog.count(*)::int from public.my_staff_invitations()), 0, 'otra persona no ve la invitación de Toni, y la suya ha caducado');
select throws_ok(
  $$ select public.accept_staff_invitation('a8000000-0000-4000-8000-0000000000e1') $$,
  'P0002', null, 'otra persona no puede aceptar la invitación de Toni'
);
select throws_ok(
  $$ select public.accept_staff_invitation('a8000000-0000-4000-8000-0000000000e4') $$,
  'P0002', null, 'una invitación caducada no se acepta'
);

-- Con el email sin verificar, no se ve ni se acepta
select set_config('request.jwt.claims', json_build_object(
  'sub', 'e5555555-0000-4000-8000-0000000000e5', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select pg_catalog.count(*)::int from public.my_staff_invitations()), 0, 'sin verificar el email no se ve la invitación');
select throws_ok(
  $$ select public.accept_staff_invitation('a8000000-0000-4000-8000-0000000000e3') $$,
  'P0002', null, 'sin verificar el email no se acepta'
);

-- Toni la ve y la acepta
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-0000000000e3', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select results_eq(
  $$ select salon_name, staff_name from public.my_staff_invitations() $$,
  $$ values ('Invita A'::text, 'Toni'::text) $$,
  'Toni ve su invitación con el salón y su nombre'
);
select is(
  public.accept_staff_invitation('a8000000-0000-4000-8000-0000000000e1'),
  'a1000000-0000-4000-8000-0000000000e1'::uuid,
  'Toni acepta y entra en el salón A'
);
select is(
  (select role::text from public.memberships where salon_id = 'a1000000-0000-4000-8000-0000000000e1' and user_id = 'c3333333-0000-4000-8000-0000000000e3'),
  'staff',
  'Toni tiene rol de profesional'
);
select is(
  (select user_id from public.staff where id = 'a7000000-0000-4000-8000-0000000000e1'),
  'c3333333-0000-4000-8000-0000000000e3'::uuid,
  'su ficha queda enlazada a su cuenta'
);
select throws_ok(
  $$ select public.accept_staff_invitation('a8000000-0000-4000-8000-0000000000e1') $$,
  'P0002', null, 'la invitación no sirve dos veces'
);

-- Toni, como staff, no puede invitar ni quitar accesos
select throws_ok(
  $$ select public.revoke_staff_access('a1000000-0000-4000-8000-0000000000e1', 'a7000000-0000-4000-8000-0000000000e3') $$,
  '42501', null, 'un profesional no quita accesos'
);

-- El owner de A le quita el acceso: deja de ver el salón al momento
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-0000000000e1', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select lives_ok(
  $$ select public.revoke_staff_access('a1000000-0000-4000-8000-0000000000e1', 'a7000000-0000-4000-8000-0000000000e1') $$,
  'el owner de A quita el acceso a Toni'
);
select throws_ok(
  $$ select public.accept_staff_invitation('a8000000-0000-4000-8000-0000000000e5') $$,
  'P0001', null, 'quien ya está en el salón no acepta otra invitación'
);
select throws_ok(
  $$ select public.revoke_staff_access('a1000000-0000-4000-8000-0000000000e1', 'a7000000-0000-4000-8000-0000000000e7') $$,
  'P0001', null, 'nunca se quita el acceso a un owner'
);
reset role;
update app.staff_invitation_sends set sent = 20 where salon_id = 'a1000000-0000-4000-8000-0000000000e1';
set local role authenticated;
select throws_ok(
  $$ insert into public.staff_invitations (salon_id, staff_id, email, invited_by)
     values ('a1000000-0000-4000-8000-0000000000e1', 'a7000000-0000-4000-8000-0000000000e6', 'ona@test.local', 'a1111111-0000-4000-8000-0000000000e1') $$,
  'P0001', null, 'como mucho 20 invitaciones al día por salón'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c3333333-0000-4000-8000-0000000000e3', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is((select pg_catalog.count(*)::int from public.salons where id = 'a1000000-0000-4000-8000-0000000000e1'), 0, 'Toni ya no ve el salón A');

reset role;
select is(
  (select user_id from public.staff where id = 'a7000000-0000-4000-8000-0000000000e1'),
  null,
  'la ficha de Toni queda sin cuenta'
);
select results_eq(
  $$ select st.user_id, m.role::text from public.staff st
     join public.memberships m on m.user_id = st.user_id and m.salon_id = st.salon_id
     where st.id = 'a7000000-0000-4000-8000-0000000000e7' $$,
  $$ values ('a1111111-0000-4000-8000-0000000000e1'::uuid, 'owner'::text) $$,
  'el owner sigue enlazado a su ficha y con su rol'
);

select * from finish();
rollback;
