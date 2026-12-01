-- Registro de auditoría (RF-64, RNF-40; ADR 0023): solo lo ve el propietario, nadie lo cambia
-- ni lo borra, se rellena solo con el equipo y las fichas, y desaparece al borrar el salón.
begin;

select plan(35);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000002', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000003', 'toni-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000004', 'coowner-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

-- La propietaria de A ha activado la MFA: con aal2 lee el registro en cualquier entorno.
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('f0f0f0f0-0000-4000-8000-0000000000f1', 'a1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Auditoría A', 'auditoria-a', 'es'),
  ('b2000000-0000-4000-8000-00000000000b', 'Auditoría B', 'auditoria-b', 'es');

insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

select is(
  (select count(*)::int from public.audit_log),
  0, 'crear el salón con su propietario no apunta nada'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.audit_log'::regclass),
  'audit_log tiene RLS activada'
);

-- ----- Equipo y fichas: los disparadores apuntan solos
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000002', 'reception');
select is(
  (select count(*)::int from public.audit_log where action = 'team_added'),
  1, 'añadir a alguien al equipo se apunta'
);

-- Un copropietario y un cambio de rol sí quedan apuntados
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000004', 'owner');
select is(
  (select count(*)::int from public.audit_log where action = 'team_added'),
  2, 'añadir a otro propietario se apunta'
);
update public.memberships set role = 'reception'
where user_id = 'a1111111-0000-4000-8000-000000000004';
select is(
  (select count(*)::int from public.audit_log where action = 'team_role_changed'),
  1, 'cambiar el rol de una cuenta se apunta'
);
update public.memberships set role = 'reception'
where user_id = 'a1111111-0000-4000-8000-000000000004';
select is(
  (select count(*)::int from public.audit_log where action = 'team_role_changed'),
  1, 'actualizar sin cambiar el rol no apunta nada'
);
delete from public.memberships where user_id = 'a1111111-0000-4000-8000-000000000004';
select is(
  (select count(*)::int from public.audit_log where action = 'team_removed'),
  1, 'quitar esa cuenta se apunta'
);

insert into public.staff (id, salon_id, name, user_id)
values ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni', null);
select is(
  (select count(*)::int from public.audit_log where action = 'staff_added'),
  1, 'añadir un profesional se apunta'
);

insert into public.clients (id, salon_id, name, phone)
values
  ('a7000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Ana Soler', '+34600000001'),
  ('a7000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Ana S.', '+34600000002');

-- La limpieza automática no tiene cuenta detrás
delete from public.clients where id = 'a7000000-0000-4000-8000-000000000002';
select is(
  (select actor_id from public.audit_log where action = 'client_purged'),
  null, 'borrar una ficha sin sesión se apunta como limpieza automática'
);

update public.clients
set anonymized_at = now(), name = 'Cliente suprimido'
where id = 'a7000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::int from public.audit_log where action = 'client_erased'),
  1, 'suprimir los datos de un cliente se apunta'
);

delete from public.staff where id = 'a6000000-0000-4000-8000-000000000001';
delete from public.memberships where user_id = 'a1111111-0000-4000-8000-000000000002';
select is(
  (select count(*)::int from public.audit_log where action in ('staff_removed', 'team_removed')),
  3, 'quitar a un profesional o a una cuenta se apunta'
);

select ok(
  not exists (
    select 1 from public.audit_log where to_jsonb(audit_log)::text ~* 'Ana|Soler|Toni|600000'
  ),
  'el registro no contiene nombres ni teléfonos'
);

-- ----- Inmutable, también para quien tenga permisos de tabla
select throws_ok(
  $$ update public.audit_log set action = 'export' $$,
  '42501', 'audit log is immutable', 'no se puede cambiar una fila'
);
select throws_ok(
  $$ delete from public.audit_log where action = 'team_added' $$,
  '42501', 'audit log is immutable', 'no se puede borrar una fila'
);
select throws_ok(
  $$ truncate public.audit_log $$,
  '42501', 'audit log is immutable', 'no se puede vaciar'
);
select throws_ok(
  $$ insert into public.audit_log (salon_id, action)
     values ('a1000000-0000-4000-8000-00000000000a', 'inventada') $$,
  '23514', null, 'solo se aceptan las acciones conocidas'
);

set local role authenticated;

-- ----- Propietaria de A (con MFA)
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select ok(
  (select count(*)::int from public.audit_log) >= 6, 'la propietaria ve el registro de su salón'
);
select is(
  (select count(distinct salon_id)::int from public.audit_log),
  1, 'y solo el de su salón'
);
select lives_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'export') $$,
  'la propietaria apunta una exportación'
);
select is(
  (select actor_id from public.audit_log where action = 'export'),
  'a1111111-0000-4000-8000-000000000001'::uuid, 'con su cuenta como autora'
);
select throws_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'client_purged') $$,
  '22023', 'action not allowed', 'no se pueden apuntar acciones a mano que no sean de la web'
);
select throws_ok(
  $$ insert into public.audit_log (salon_id, action)
     values ('a1000000-0000-4000-8000-00000000000a', 'export') $$,
  '42501', null, 'nadie inserta directamente desde la API'
);
select throws_ok(
  $$ select public.record_audit('b2000000-0000-4000-8000-00000000000b', 'export') $$,
  '42501', 'not allowed', 'no se apunta en un salón ajeno'
);

-- ----- Una cuenta que firma con aal1 y tiene MFA no lee el registro
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select count(*)::int from public.audit_log),
  0, 'sin verificar el segundo factor no se lee el registro'
);

-- ----- Propietaria de B: no ve el registro de A
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  (select count(*)::int from public.audit_log),
  0, 'otro propietario no ve el registro ajeno'
);

-- ----- Profesional: no ve el registro ni exporta
reset role;
insert into public.memberships (salon_id, user_id, role)
values ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000003', 'staff');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000003', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select count(*)::int from public.audit_log),
  0, 'un profesional no ve el registro'
);
select throws_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'export') $$,
  '42501', 'not allowed', 'un profesional no apunta exportaciones'
);

-- Un profesional (no recepción) tampoco exporta fichas; recepción sí
select throws_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'client_exported') $$,
  '42501', 'not allowed', 'un profesional no apunta exportaciones de clientes'
);
reset role;
update public.memberships set role = 'reception'
where user_id = 'a1111111-0000-4000-8000-000000000003';
set local role authenticated;
select lives_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'client_exported') $$,
  'recepción sí apunta la exportación de los datos de un cliente'
);
select is(
  (select count(*)::int from public.audit_log),
  0, 'pero recepción tampoco ve el registro'
);
select throws_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'export') $$,
  '42501', 'not allowed', 'ni apunta la exportación completa'
);

-- ----- Borrar el salón borra su registro
reset role;
select ok(
  (select count(*)::int from public.audit_log where salon_id = 'a1000000-0000-4000-8000-00000000000a') > 0,
  'el salón A tiene registro'
);
delete from public.salons where id = 'a1000000-0000-4000-8000-00000000000a';
select is(
  (select count(*)::int from public.audit_log where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  0, 'al borrar el salón se borra su registro'
);
select is(
  (select count(*)::int from public.audit_log where salon_id = 'b2000000-0000-4000-8000-00000000000b'),
  0, 'y el de otros salones no cambia'
);
select lives_ok(
  $$ delete from public.salons where id = 'b2000000-0000-4000-8000-00000000000b' $$,
  'borrar un salón con equipo y fichas no falla por los disparadores'
);

select * from finish();
rollback;
