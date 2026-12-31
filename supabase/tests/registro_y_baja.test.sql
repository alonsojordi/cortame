-- Registro de actividad (servicios y horario) y comprobación explícita de la baja inmediata
-- (RF-64, RF-65; ADR 0059).
begin;

select plan(17);

insert into auth.users (id, email, aud, role)
values
  ('c1111111-0000-4000-8000-000000000001', 'owner-c@test.local', 'authenticated', 'authenticated'),
  ('c1111111-0000-4000-8000-000000000002', 'recep-c@test.local', 'authenticated', 'authenticated'),
  ('d2222222-0000-4000-8000-000000000001', 'owner-d@test.local', 'authenticated', 'authenticated');

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('f0f0f0f0-0000-4000-8000-0000000000f7', 'c1111111-0000-4000-8000-000000000001', 'totp', 'verified', now(), now());

insert into public.salons (id, name, slug, default_locale)
values
  ('c1000000-0000-4000-8000-00000000000c', 'Registro C', 'registro-c', 'es'),
  ('d2000000-0000-4000-8000-00000000000d', 'Registro D', 'registro-d', 'es');
insert into public.memberships (salon_id, user_id, role)
values
  ('c1000000-0000-4000-8000-00000000000c', 'c1111111-0000-4000-8000-000000000001', 'owner'),
  ('c1000000-0000-4000-8000-00000000000c', 'c1111111-0000-4000-8000-000000000002', 'reception'),
  ('d2000000-0000-4000-8000-00000000000d', 'd2222222-0000-4000-8000-000000000001', 'owner');

-- Sin el horario por defecto que crea el alta
delete from public.working_hours where salon_id = 'c1000000-0000-4000-8000-00000000000c';

-- Lo que ocurre en la transacción que crea el salón no se apunta (el alta con sus plantillas)
insert into public.services (id, salon_id, name, buffer_minutes)
values ('c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000000c', 'Corte inicial', 0);
insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
values ('c1000000-0000-4000-8000-00000000000c', 1, '09:00', '14:00');
select is(
  (select count(*)::int from public.audit_log
   where salon_id = 'c1000000-0000-4000-8000-00000000000c'
     and action in ('service_added', 'service_removed', 'hours_changed')),
  0, 'el alta del salón con sus servicios y horario no apunta nada'
);

-- A partir de aquí el salón ya existía antes
update public.salons set created_at = now() - interval '1 day';

insert into public.services (id, salon_id, name, buffer_minutes)
values ('c5000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-00000000000c', 'Tinte', 0);
select is(
  (select count(*)::int from public.audit_log
   where salon_id = 'c1000000-0000-4000-8000-00000000000c' and action = 'service_added'),
  1, 'añadir un servicio queda apuntado'
);
delete from public.services where id = 'c5000000-0000-4000-8000-000000000002';
select is(
  (select count(*)::int from public.audit_log
   where salon_id = 'c1000000-0000-4000-8000-00000000000c' and action = 'service_removed'),
  1, 'quitar un servicio queda apuntado'
);

-- Guardar el horario borra e inserta varias filas, pero se apunta una sola vez
delete from public.working_hours where salon_id = 'c1000000-0000-4000-8000-00000000000c';
insert into public.working_hours (salon_id, weekday, starts_at, ends_at)
values
  ('c1000000-0000-4000-8000-00000000000c', 1, '09:00', '14:00'),
  ('c1000000-0000-4000-8000-00000000000c', 2, '09:00', '14:00');
select is(
  (select count(*)::int from public.audit_log
   where salon_id = 'c1000000-0000-4000-8000-00000000000c' and action = 'hours_changed'),
  1, 'cambiar el horario se apunta una sola vez por guardado'
);

-- Archivar un servicio con citas cuenta como quitarlo
insert into public.services (id, salon_id, name, buffer_minutes)
values ('c5000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-00000000000c', 'Peinado', 0);
update public.services set active = false where id = 'c5000000-0000-4000-8000-000000000003';
select is(
  (select count(*)::int from public.audit_log
   where salon_id = 'c1000000-0000-4000-8000-00000000000c' and action = 'service_removed'),
  2, 'archivar un servicio queda apuntado como quitado'
);

-- Un cambio directo de una fila del horario del salón (sin pasar por guardar el horario) también
-- se apunta; el de un profesional, no.
update public.salons set created_at = now() - interval '1 day' where id = 'd2000000-0000-4000-8000-00000000000d';
update public.working_hours set ends_at = '19:00'
where salon_id = 'd2000000-0000-4000-8000-00000000000d' and weekday = 1;
select is(
  (select count(*)::int from public.audit_log
   where salon_id = 'd2000000-0000-4000-8000-00000000000d' and action = 'hours_changed'),
  1, 'cambiar una fila del horario directamente también se apunta'
);

-- ----- Baja inmediata: comprobación explícita
select ok(not has_function_privilege('anon', 'public.owner_deletion_due(uuid)', 'execute'), 'anon no comprueba bajas');
select ok(has_function_privilege('authenticated', 'public.owner_deletion_due(uuid)', 'execute'), 'una cuenta con sesión sí la llama');

insert into public.deletion_receipts (id, salon_ref, scheduled_at)
values
  ('c9000000-0000-4000-8000-000000000001', 'ref-c', now() - interval '1 hour'),
  ('d9000000-0000-4000-8000-000000000001', 'ref-d', now() - interval '1 hour');
insert into public.salon_deletions (salon_id, receipt_id, requested_by, wait_days, scheduled_at)
values
  ('c1000000-0000-4000-8000-00000000000c', 'c9000000-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001', 1, now() - interval '1 hour'),
  ('d2000000-0000-4000-8000-00000000000d', 'd9000000-0000-4000-8000-000000000001', 'd2222222-0000-4000-8000-000000000001', 1, now() - interval '1 hour');

set local role authenticated;

-- Recepción del propio salón: no
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c1111111-0000-4000-8000-000000000002', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c') $$,
  '42501', 'not allowed', 'recepción no puede comprobar ni ejecutar la baja'
);

-- Propietario de otro salón: no
select set_config('request.jwt.claims', json_build_object(
  'sub', 'd2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c') $$,
  '42501', 'not allowed', 'el propietario de otro salón no puede'
);

-- Propietaria sin segundo factor en la sesión (aal1) pero con MFA activada: no
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
select throws_ok(
  $$ select public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c') $$,
  '42501', 'not allowed', 'la propietaria sin el segundo factor de la sesión no puede'
);

-- Propietaria con segundo factor y espera vencida: sí
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c'),
  true, 'la propietaria con MFA y la espera vencida puede borrar ya'
);

-- Sin sesión (anon): no
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok(
  $$ select public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c') $$,
  '42501', null, 'sin sesión no se comprueba'
);

-- Espera aún sin vencer: false
reset role;
update public.salon_deletions set scheduled_at = now() + interval '3 days'
where salon_id = 'c1000000-0000-4000-8000-00000000000c';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is(
  public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c'),
  false, 'con la espera sin vencer no se puede borrar ya'
);

-- Sin baja pedida: P0002
reset role;
delete from public.salon_deletions where salon_id = 'c1000000-0000-4000-8000-00000000000c';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'c1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.owner_deletion_due('c1000000-0000-4000-8000-00000000000c') $$,
  'P0002', 'no pending deletion', 'sin baja pedida no hay nada que borrar'
);

reset role;

-- Borrar el salón con servicios, horario y baja no rompe los disparadores del registro
select lives_ok(
  $$ delete from public.salons where id = 'c1000000-0000-4000-8000-00000000000c' $$,
  'borrar un salón con servicios y horario funciona'
);
select is(
  (select count(*)::int from public.audit_log where salon_id = 'c1000000-0000-4000-8000-00000000000c'),
  0, 'y su registro desaparece con él'
);

select * from finish();
rollback;
