-- Baja del salón (RF-65; ADR 0023): solo el propietario con una exportación reciente, espera
-- configurable, cancelación, borrado completo y justificante sin datos personales.
begin;

select plan(40);

insert into auth.users (id, email, aud, role)
values
  ('a1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('a1111111-0000-4000-8000-000000000002', 'recep-a@test.local', 'authenticated', 'authenticated'),
  ('b2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('f0f0f0f0-0000-4000-8000-0000000000f1', 'a1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug, default_locale)
values
  ('a1000000-0000-4000-8000-00000000000a', 'Baja Secreta A', 'baja-a', 'es'),
  ('b2000000-0000-4000-8000-00000000000b', 'Baja Otra B', 'baja-b', 'es');
insert into public.memberships (salon_id, user_id, role)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000001', 'owner'),
  ('a1000000-0000-4000-8000-00000000000a', 'a1111111-0000-4000-8000-000000000002', 'reception'),
  ('b2000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000001', 'owner');

-- Datos de los dos salones
insert into public.services (id, salon_id, name, buffer_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Corte', 0),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Corte B', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values
  ('a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 1, 'active', 30),
  ('b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values
  ('a6000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Toni'),
  ('b6000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values
  ('a6000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 0),
  ('b6000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 0);
insert into public.clients (id, salon_id, name, phone)
values
  ('a7000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-00000000000a', 'Ana Soler', '+34600000001'),
  ('a7000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-00000000000a', 'Luis Gómez', '+34600000002'),
  ('b7000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-00000000000b', 'Bea Cliente', '+34600000003');
insert into public.client_notes (salon_id, client_id, body)
values ('a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'Fórmula 6.1');
insert into public.appointments (salon_id, client_id, status, source, starts_at, ends_at, contact_name)
values
  ('a1000000-0000-4000-8000-00000000000a', 'a7000000-0000-4000-8000-000000000001', 'confirmed', 'manual', '2099-03-01 09:00+00', '2099-03-01 09:30+00', 'Ana Soler'),
  ('b2000000-0000-4000-8000-00000000000b', 'b7000000-0000-4000-8000-000000000001', 'confirmed', 'manual', '2099-03-01 09:00+00', '2099-03-01 09:30+00', 'Bea Cliente');

select ok(not has_function_privilege('anon', 'public.request_salon_deletion(uuid, integer)', 'execute'), 'anon no pide bajas');
select ok(not has_function_privilege('authenticated', 'public.execute_salon_deletion(uuid)', 'execute'), 'ni un usuario ejecuta bajas');
select ok(not has_function_privilege('authenticated', 'public.due_salon_deletions()', 'execute'), 'ni lista las vencidas');
select ok(has_function_privilege('service_role', 'public.execute_salon_deletion(uuid)', 'execute'), 'la clave secreta sí ejecuta bajas');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.deletion_receipts'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.salon_deletions'::regclass),
  'justificantes y bajas pendientes tienen RLS activada'
);

set local role authenticated;

-- ----- Permisos
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 14) $$,
  '42501', 'not allowed', 'recepción no pide la baja'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 14) $$,
  '42501', 'not allowed', 'el propietario de otro salón no pide la baja de este'
);
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 14) $$,
  '42501', 'not allowed', 'la propietaria con la MFA sin verificar tampoco'
);

-- ----- Propietaria con MFA
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 14) $$,
  '55000', 'export required', 'sin exportación previa no hay baja'
);

-- La exportación de hace 8 días no vale; la de hoy sí
reset role;
insert into public.audit_log (salon_id, action, created_at)
values ('a1000000-0000-4000-8000-00000000000a', 'export', now() - interval '8 days');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 14) $$,
  '55000', 'export required', 'una exportación de hace 8 días no vale'
);
select lives_ok(
  $$ select public.record_audit('a1000000-0000-4000-8000-00000000000a', 'export') $$,
  'la propietaria exporta'
);

select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 0) $$,
  '22023', 'wait out of range', 'la espera mínima es de 1 día'
);
select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 31) $$,
  '22023', 'wait out of range', 'la espera máxima es de 30 días'
);

create temp table req as
select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 7) as r;
grant all on req to authenticated, anon;

select ok(
  (select (r ->> 'scheduled_at')::timestamptz between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour' from req),
  'la baja queda programada a los 7 días'
);
select is(
  (select count(*)::int from public.salon_deletions where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  1, 'la propietaria ve su baja pendiente'
);
select throws_ok(
  $$ select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 7) $$,
  '23505', 'already requested', 'no se pide dos veces'
);
select is(
  (select count(*)::int from public.audit_log where action = 'deletion_requested'),
  1, 'pedir la baja queda en el registro'
);

-- ----- El justificante se puede verificar sin sesión y no lleva datos personales
select set_config('request.jwt.claims', '', true);
set local role anon;
select is(
  (select public.verify_deletion_receipt((select (r ->> 'receipt_id')::uuid from req)) ->> 'status'),
  'pending', 'cualquiera verifica el justificante con su identificador'
);
select ok(
  public.verify_deletion_receipt((select (r ->> 'receipt_id')::uuid from req))::text !~* 'Baja Secreta|baja-a|a1000000',
  'el justificante no lleva el nombre ni el id del salón'
);
select is(
  (select public.verify_deletion_receipt((select (r ->> 'receipt_id')::uuid from req)) -> 'salon_ref'),
  'null'::jsonb, 'mientras el salón existe, el justificante no publica la referencia del salón'
);
select is(
  public.verify_deletion_receipt('00000000-0000-4000-8000-000000000000'), null,
  'un identificador que no existe no devuelve nada'
);
select throws_ok(
  $$ select * from public.deletion_receipts $$, '42501', null, 'no se lee la tabla de justificantes'
);
set local role authenticated;

-- ----- Cancelar y volver a pedir
select set_config('request.jwt.claims', json_build_object(
  'sub', 'a1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select lives_ok(
  $$ select public.cancel_salon_deletion('a1000000-0000-4000-8000-00000000000a') $$,
  'la propietaria cancela la baja'
);
select is(
  (select public.verify_deletion_receipt((select (r ->> 'receipt_id')::uuid from req)) ->> 'status'),
  'cancelled', 'el justificante pasa a cancelado'
);
select throws_ok(
  $$ select public.cancel_salon_deletion('a1000000-0000-4000-8000-00000000000a') $$,
  'P0002', 'no pending deletion', 'no hay nada que cancelar dos veces'
);
create temp table req2 as
select public.request_salon_deletion('a1000000-0000-4000-8000-00000000000a', 1) as r;
grant all on req2 to authenticated;
select ok(
  (select r ->> 'receipt_id' from req2) <> (select r ->> 'receipt_id' from req),
  'una baja nueva tiene un justificante nuevo'
);

-- ----- Aislamiento
select set_config('request.jwt.claims', json_build_object(
  'sub', 'b2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select is(
  (select count(*)::int from public.salon_deletions), 0, 'otro salón no ve la baja pendiente'
);
select throws_ok(
  $$ select public.cancel_salon_deletion('a1000000-0000-4000-8000-00000000000a') $$,
  '42501', 'not allowed', 'ni la cancela'
);

-- ----- Ejecutar: todavía no toca, y luego sí
reset role;
select is(
  (select count(*)::int from public.due_salon_deletions()), 0, 'aún no hay bajas vencidas'
);
select throws_ok(
  $$ select public.execute_salon_deletion('a1000000-0000-4000-8000-00000000000a') $$,
  'P0002', 'no due deletion', 'no se ejecuta antes de tiempo'
);

update public.salon_deletions set scheduled_at = now() - interval '1 minute';
select is(
  (select count(*)::int from public.due_salon_deletions()), 1, 'tras la espera, la baja está vencida'
);

create temp table receipt as
select public.execute_salon_deletion('a1000000-0000-4000-8000-00000000000a') as id;

select is(
  (select count(*)::int from public.salons where id = 'a1000000-0000-4000-8000-00000000000a'),
  0, 'el salón ya no existe'
);
-- Ninguna tabla de public conserva filas del salón borrado
select is(
  (select count(*)::int from (
    select 1 where false
    union all select 1 from public.memberships where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.clients where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.client_notes where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.appointments where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.appointment_items where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.appointment_segments where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.services where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.staff where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.audit_log where salon_id = 'a1000000-0000-4000-8000-00000000000a'
    union all select 1 from public.salon_deletions where salon_id = 'a1000000-0000-4000-8000-00000000000a'
  ) x),
  0, 'no queda ninguna fila del salón'
);
-- Revisión general: ninguna tabla con columna salon_id conserva el salón
create function pg_temp.rows_left(p_salon uuid) returns integer language plpgsql as $f$
declare t record; n integer; total integer := 0;
begin
  for t in
    select c.table_schema, c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.column_name = 'salon_id' and c.table_schema in ('public', 'app') and tb.table_type = 'BASE TABLE'
  loop
    execute format('select count(*) from %I.%I where salon_id = $1', t.table_schema, t.table_name) into n using p_salon;
    total := total + n;
  end loop;
  return total;
end $f$;
select is(pg_temp.rows_left('a1000000-0000-4000-8000-00000000000a'), 0, 'ninguna tabla con salon_id conserva datos del salón');
select is(
  (select count(*)::int from public.clients where salon_id = 'b2000000-0000-4000-8000-00000000000b'),
  1, 'los datos del otro salón siguen intactos'
);
select is(
  (select count(*)::int from auth.users where id in ('a1111111-0000-4000-8000-000000000001', 'a1111111-0000-4000-8000-000000000002')),
  2, 'las cuentas de las personas no se borran con el salón'
);

-- ----- El justificante final
select results_eq(
  $$ select status, clients_deleted, appointments_deleted, services_deleted, staff_deleted,
            executed_at is not null, fingerprint ~ '^[0-9a-f]{64}$'
     from public.deletion_receipts where id = (select id from receipt) $$,
  $$ values ('executed', 2, 1, 1, 1, true, true) $$,
  'el justificante recoge cuántas fichas había y su huella'
);
select is(
  (select fingerprint from public.deletion_receipts where id = (select id from receipt)),
  encode(sha256(convert_to(app.deletion_fingerprint_text(
    (select id from receipt),
    encode(sha256(convert_to('a1000000-0000-4000-8000-00000000000a', 'UTF8')), 'hex'),
    (select requested_at from public.deletion_receipts where id = (select id from receipt)),
    (select executed_at from public.deletion_receipts where id = (select id from receipt)),
    2, 1, 1, 1), 'UTF8')), 'hex'),
  'la huella se puede recomponer a partir de los datos del justificante'
);
select ok(
  not exists (
    select 1 from public.deletion_receipts r
    where to_jsonb(r)::text ~* 'Baja Secreta|baja-a|Ana|Soler|Luis|600000|a1000000|owner-a'
  ),
  'el justificante no contiene nombres, teléfonos ni el id del salón'
);
select is(
  (select count(*)::int from public.audit_log where salon_id = 'a1000000-0000-4000-8000-00000000000a'),
  0, 'el registro de actividad del salón se borra con él'
);

select * from finish();
rollback;
