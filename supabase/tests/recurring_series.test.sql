-- Citas recurrentes (RF-29): las que chocan no se fuerzan, se cancela la serie entera o una
-- sola cita, y los salones no se ven entre sí.
begin;

select plan(20);

insert into auth.users (id, email, aud, role)
values
  ('d1111111-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated'),
  ('d2222222-0000-4000-8000-000000000001', 'owner-b@test.local', 'authenticated', 'authenticated');
insert into public.salons (id, name, slug, default_locale)
values
  ('d1000000-0000-4000-8000-00000000000a', 'Serie A', 'serie-a', 'es'),
  ('d2000000-0000-4000-8000-00000000000b', 'Serie B', 'serie-b', 'es');
insert into public.memberships (salon_id, user_id, role)
values
  ('d1000000-0000-4000-8000-00000000000a', 'd1111111-0000-4000-8000-000000000001', 'owner'),
  ('d2000000-0000-4000-8000-00000000000b', 'd2222222-0000-4000-8000-000000000001', 'owner');
insert into public.services (id, salon_id, name, buffer_minutes)
values ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 'Corte', 0);
insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
values ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 1, 'active', 30);
insert into public.staff (id, salon_id, name)
values ('d6000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 'Toni');
insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
values ('d6000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000000a', 0);

select ok(not has_function_privilege('anon', 'public.create_appointment_series(uuid, uuid, uuid, timestamptz[], smallint, text, text, text)', 'execute'), 'anon no puede crear series');
select ok(not has_function_privilege('anon', 'public.cancel_appointment_series(uuid)', 'execute'), 'anon no puede cancelar series');
select ok(not has_table_privilege('anon', 'public.appointment_series', 'select'), 'anon no lee series');
select ok((select relrowsecurity from pg_class where oid = 'public.appointment_series'::regclass), 'la tabla tiene RLS');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'd1111111-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);

-- Otra persona ya tiene la tercera semana (2099-01-26 10:00)
select lives_ok(
  $$ select public.create_manual_appointment('d1000000-0000-4000-8000-00000000000a',
       'd5000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001',
       '2099-01-26 10:00+00', 'Eva', '+34600000099') $$,
  'una cita previa ocupa una de las fechas'
);

create temporary table made (series_id uuid, starts_at timestamptz, appointment_id uuid) on commit drop;
grant all on made to authenticated;

select lives_ok(
  $$ insert into made select * from public.create_appointment_series(
       'd1000000-0000-4000-8000-00000000000a', 'd5000000-0000-4000-8000-000000000001',
       'd6000000-0000-4000-8000-000000000001',
       array['2099-01-12 10:00+00', '2099-01-19 10:00+00', '2099-01-26 10:00+00', '2099-02-02 10:00+00']::timestamptz[],
       1::smallint, 'Ana', '+34600000001', null) $$,
  'se crea una serie de cuatro citas'
);
select is((select count(*)::integer from made where appointment_id is not null), 3, 'se crean las tres que caben');
select results_eq(
  $$ select starts_at from made where appointment_id is null $$,
  $$ values ('2099-01-26 10:00+00'::timestamptz) $$,
  'la que choca se devuelve sin cita, no se fuerza'
);
select is((select count(distinct series_id)::integer from made), 1, 'todas las filas llevan la misma serie');
select is(
  (select count(*)::integer from public.appointments where series_id = (select series_id from made where series_id is not null limit 1)),
  3, 'las citas creadas quedan enlazadas a la serie'
);
select is(
  (select count(*)::integer from public.appointments where starts_at = '2099-01-26 10:00+00'),
  1, 'en la fecha ocupada solo está la cita previa'
);

-- Cancelar una sola cita de la serie deja las demás
select lives_ok(
  $$ select public.cancel_appointment((select appointment_id from made where starts_at = '2099-01-19 10:00+00')) $$,
  'se cancela una sola cita de la serie'
);
select is(
  (select count(*)::integer from public.appointments
   where series_id = (select series_id from made where series_id is not null limit 1) and status = 'confirmed'),
  2, 'las otras dos siguen confirmadas'
);

-- Cancelar la serie entera: solo las futuras que siguen activas
select is(
  (select count(*)::integer from public.cancel_appointment_series((select series_id from made where series_id is not null limit 1))),
  2, 'cancelar la serie cancela las dos citas que quedaban'
);
select is(
  (select count(*)::integer from public.appointments
   where series_id = (select series_id from made where series_id is not null limit 1) and status = 'confirmed'),
  0, 'no queda ninguna activa'
);

-- Validaciones y permisos
select throws_ok(
  $$ select * from public.create_appointment_series('d1000000-0000-4000-8000-00000000000a',
       'd5000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001',
       array[]::timestamptz[], 1::smallint, 'Ana', '+34600000001', null) $$,
  '22023', null, 'una serie lleva al menos una fecha'
);
select throws_ok(
  $$ select * from public.create_appointment_series('d1000000-0000-4000-8000-00000000000a',
       'd5000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001',
       array['2099-03-02 10:00+00', '2099-03-09 10:00+00']::timestamptz[], 0::smallint, 'Ana', '+34600000001', null) $$,
  '22023', null, 'el intervalo va de 1 a 12 semanas'
);

select set_config('request.jwt.claims', json_build_object(
  'sub', 'd2222222-0000-4000-8000-000000000001', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select * from public.create_appointment_series('d1000000-0000-4000-8000-00000000000a',
       'd5000000-0000-4000-8000-000000000001', 'd6000000-0000-4000-8000-000000000001',
       array['2099-03-02 10:00+00', '2099-03-09 10:00+00']::timestamptz[], 1::smallint, 'Ana', '+34600000001', null) $$,
  '42501', null, 'otro salón no puede crear series en este'
);
select is((select count(*)::integer from public.appointment_series), 0, 'otro salón no ve las series de este');
select throws_ok(
  $$ select * from public.cancel_appointment_series('d9999999-0000-4000-8000-000000000001') $$,
  '42501', null, 'una serie inexistente o ajena no se puede cancelar'
);

select * from finish();
rollback;
