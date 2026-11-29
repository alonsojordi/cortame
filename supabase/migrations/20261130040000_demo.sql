-- Datos de demostración y cuentas demo por rol (ADR 0012). Solo con el modo prueba (ADR 0010).
-- Requisitos: RNF-35. RGPD art. 5.1.c y 25 (minimización y protección desde el diseño).
--
-- - app.demo_accounts: las cuentas compartidas de la demo (gestor y administrador). Esquema
--   app, sin permisos para anon ni authenticated.
-- - app.demo_reset(): borra y vuelve a crear las cuentas demo, las dos peluquerías demo y todo
--   lo que el gestor demo haya creado. Se niega si el modo prueba está apagado, así que en
--   producción no hace nada. Solo la ejecuta el rol postgres: el seed local, el workflow de
--   staging tras cada despliegue y el workflow diario (demo-diaria.yml).
-- - Un salón es "demo" si todas las personas con acceso son cuentas demo, o si es una de
--   las dos peluquerías demo. Nunca se borra un salón que tenga a alguien real.
-- - Todo es inventado: correos @example.com (RFC 2606) y teléfonos que no son de nadie.

-- ---------------------------------------------------------------------------
-- Cuentas demo
-- ---------------------------------------------------------------------------
create table app.demo_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kind text not null
    constraint demo_accounts_kind check (kind in ('manager', 'admin'))
    constraint demo_accounts_kind_key unique
);

comment on table app.demo_accounts is
  'Cuentas compartidas de la demo: gestor y administrador (ADR 0012). Las crea app.demo_reset().';

alter table app.demo_accounts enable row level security;
-- Sin políticas: nadie con anon o authenticated la lee ni la escribe.
revoke all on table app.demo_accounts from public, anon, authenticated;

-- Las dos peluquerías demo tienen ids fijos.
create function app.demo_fixed_salon_ids()
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'de5a0000-0000-4000-8000-000000000001'::uuid,
    'de5a0000-0000-4000-8000-000000000002'::uuid
  ];
$$;

revoke all on function app.demo_fixed_salon_ids() from public;

-- ---------------------------------------------------------------------------
-- ¿Es un salón de la demo?
-- ---------------------------------------------------------------------------
create function app.is_demo_salon(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_salon_id = any (app.demo_fixed_salon_ids())
    or (
      exists (
        select 1 from public.memberships m
        join app.demo_accounts d on d.user_id = m.user_id
        where m.salon_id = p_salon_id
      )
      and not exists (
        select 1 from public.memberships m
        where m.salon_id = p_salon_id
          and not exists (select 1 from app.demo_accounts d where d.user_id = m.user_id)
      )
    );
$$;

revoke all on function app.is_demo_salon(uuid) from public;

comment on function app.is_demo_salon(uuid) is
  'true si el salón es de la demo: uno de los dos fijos o uno en el que solo hay cuentas demo (ADR 0012).';

-- Para la página pública de reservas: avisa de que lo que se escriba lo verá cualquiera.
create function public.is_demo_salon(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.test_mode() and app.is_demo_salon(p_salon_id);
$$;

revoke all on function public.is_demo_salon(uuid) from public;
grant execute on function public.is_demo_salon(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- ¿La sesión es de una cuenta demo? null si no, o si el modo prueba está apagado.
-- ---------------------------------------------------------------------------
create function public.demo_account_kind()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select d.kind from app.demo_accounts d
  where d.user_id = (select auth.uid()) and app.test_mode();
$$;

revoke all on function public.demo_account_kind() from public, anon;
grant execute on function public.demo_account_kind() to authenticated;

-- ---------------------------------------------------------------------------
-- Para la página de entrar (solo el servidor, con la clave secreta): correos de las cuentas
-- demo y las peluquerías demo. null si el modo prueba está apagado o la demo no está cargada.
-- ---------------------------------------------------------------------------
create function public.demo_directory()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not app.test_mode() then null
    when (select pg_catalog.count(*) from app.demo_accounts) < 2 then null
    else pg_catalog.jsonb_build_object(
      'manager_email', (select u.email from app.demo_accounts d join auth.users u on u.id = d.user_id where d.kind = 'manager'),
      'admin_email', (select u.email from app.demo_accounts d join auth.users u on u.id = d.user_id where d.kind = 'admin'),
      'salons', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name', s.name, 'slug', s.slug) order by s.id)
        from public.salons s where s.id = any (app.demo_fixed_salon_ids())
      ), '[]'::jsonb)
    )
  end;
$$;

revoke all on function public.demo_directory() from public, anon, authenticated;
grant execute on function public.demo_directory() to service_role;

-- Para la administración demo (solo el servidor): ids de los salones demo.
create function public.demo_salon_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.salons s where app.test_mode() and app.is_demo_salon(s.id);
$$;

revoke all on function public.demo_salon_ids() from public, anon, authenticated;
grant execute on function public.demo_salon_ids() to service_role;

-- ---------------------------------------------------------------------------
-- Restablecer la demo
-- ---------------------------------------------------------------------------
create function app.demo_reset()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_manager constant uuid := 'de000000-0000-4000-8000-0000000000a1';
  v_admin constant uuid := 'de000000-0000-4000-8000-0000000000a2';
  v_toni constant uuid := 'de5a0000-0000-4000-8000-000000000001';
  v_montse constant uuid := 'de5a0000-0000-4000-8000-000000000002';
  v_salon uuid;
  v_tz text;
  v_day date;
  v_dow integer;
  v_offset integer;
  r record;
  v_start timestamptz;
  v_minutes integer;
  v_appointment uuid;
  v_status public.appointment_status;
begin
  -- Fallo seguro: sin modo prueba (producción) no se toca nada.
  if not app.test_mode() then
    raise exception 'demo only in test mode' using errcode = '42501';
  end if;

  -- 1. Borrar los salones demo (en cascada: equipo, servicios, horarios, clientes y citas) y
  --    las cuentas demo (en cascada: sesiones, factores de MFA y accesos).
  -- Las citas van primero: sus servicios apuntan al equipo sin cascada.
  delete from public.appointments a where app.is_demo_salon(a.salon_id);
  delete from public.salons s where app.is_demo_salon(s.id);
  delete from auth.users u
  where u.id in (v_manager, v_admin) or u.id in (select d.user_id from app.demo_accounts d);

  -- 2. Cuentas demo. GoTrue no acepta NULL en las columnas de tokens: van vacías.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  )
  select '00000000-0000-0000-0000-000000000000', a.id, 'authenticated', 'authenticated', a.email, '',
         pg_catalog.now(), '{"provider":"email","providers":["email"]}', '{}',
         pg_catalog.now(), pg_catalog.now(), '', '', '', '', '', '', '', ''
  from (values (v_manager, 'demo-gestor@example.com'), (v_admin, 'demo-admin@example.com')) as a (id, email);

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), a.id, a.id::text, 'email',
         pg_catalog.jsonb_build_object('sub', a.id::text, 'email', a.email, 'email_verified', true),
         pg_catalog.now(), pg_catalog.now(), pg_catalog.now()
  from (values (v_manager, 'demo-gestor@example.com'), (v_admin, 'demo-admin@example.com')) as a (id, email);

  insert into app.demo_accounts (user_id, kind) values (v_manager, 'manager'), (v_admin, 'admin');

  -- 3. Las dos peluquerías. El gestor demo es propietario de las dos.
  insert into public.salons (id, name, slug, address, phone, time_zone, default_locale)
  values
    (v_toni, 'Barbería Toni (demo)', 'demo-barberia-toni',
     'Carrer de Prova 10, 46004 València', '+34600000101', 'Europe/Madrid', 'es'),
    (v_montse, 'Perruqueria Montse (demo)', 'demo-perruqueria-montse',
     'Carrer de Mostra 22, 08012 Barcelona', '+34600000102', 'Europe/Madrid', 'ca');

  insert into public.memberships (salon_id, user_id, role)
  values (v_toni, v_manager, 'owner'), (v_montse, v_manager, 'owner');

  -- 4. Profesionales. Ids fijos para poder referirse a ellos abajo.
  insert into public.staff (id, salon_id, name, sort_order, custom_hours)
  values
    ('de57af00-0000-4000-8000-000000000011', v_toni, 'Toni', 1, false),
    ('de57af00-0000-4000-8000-000000000012', v_toni, 'Laura', 2, true),
    ('de57af00-0000-4000-8000-000000000013', v_toni, 'Iván', 3, false),
    ('de57af00-0000-4000-8000-000000000021', v_montse, 'Montse', 1, false),
    ('de57af00-0000-4000-8000-000000000022', v_montse, 'Pau', 2, false),
    ('de57af00-0000-4000-8000-000000000023', v_montse, 'Núria', 3, false);

  -- 5. Servicios y sus fases (active = contigo, processing = exposición). Precios en céntimos.
  insert into public.services (id, salon_id, name, category, price_cents, price_from, buffer_minutes, sort_order)
  values
    ('de5e0000-0000-4000-8000-000000000011', v_toni, 'Corte de pelo', 'Corte', 1500, false, 0, 1),
    ('de5e0000-0000-4000-8000-000000000012', v_toni, 'Corte y barba', 'Corte', 2200, false, 5, 2),
    ('de5e0000-0000-4000-8000-000000000013', v_toni, 'Arreglo de barba', 'Barba', 1000, false, 0, 3),
    ('de5e0000-0000-4000-8000-000000000014', v_toni, 'Afeitado clásico', 'Barba', 1500, false, 5, 4),
    ('de5e0000-0000-4000-8000-000000000015', v_toni, 'Corte infantil', 'Corte', 1200, false, 0, 5),
    ('de5e0000-0000-4000-8000-000000000021', v_montse, 'Tall de cabell', 'Tall', 2500, false, 0, 1),
    ('de5e0000-0000-4000-8000-000000000022', v_montse, 'Rentar i pentinar', 'Pentinat', 1800, false, 0, 2),
    ('de5e0000-0000-4000-8000-000000000023', v_montse, 'Tint', 'Color', 4500, true, 5, 3),
    ('de5e0000-0000-4000-8000-000000000024', v_montse, 'Metxes', 'Color', 6000, true, 10, 4),
    ('de5e0000-0000-4000-8000-000000000025', v_montse, 'Tall infantil', 'Tall', 1400, false, 0, 5);

  insert into public.service_phases (service_id, salon_id, position, kind, duration_minutes)
  values
    ('de5e0000-0000-4000-8000-000000000011', v_toni, 1, 'active', 30),
    ('de5e0000-0000-4000-8000-000000000012', v_toni, 1, 'active', 40),
    ('de5e0000-0000-4000-8000-000000000013', v_toni, 1, 'active', 20),
    ('de5e0000-0000-4000-8000-000000000014', v_toni, 1, 'active', 25),
    ('de5e0000-0000-4000-8000-000000000015', v_toni, 1, 'active', 20),
    ('de5e0000-0000-4000-8000-000000000021', v_montse, 1, 'active', 45),
    ('de5e0000-0000-4000-8000-000000000022', v_montse, 1, 'active', 30),
    ('de5e0000-0000-4000-8000-000000000023', v_montse, 1, 'active', 30),
    ('de5e0000-0000-4000-8000-000000000023', v_montse, 2, 'processing', 30),
    ('de5e0000-0000-4000-8000-000000000023', v_montse, 3, 'active', 15),
    ('de5e0000-0000-4000-8000-000000000024', v_montse, 1, 'active', 60),
    ('de5e0000-0000-4000-8000-000000000024', v_montse, 2, 'processing', 30),
    ('de5e0000-0000-4000-8000-000000000024', v_montse, 3, 'active', 30),
    ('de5e0000-0000-4000-8000-000000000025', v_montse, 1, 'active', 30);

  -- Qué hace cada profesional: todos todo, salvo Iván (sin afeitado) y Pau (sin color).
  -- Núria tarda 10 minutos más en el color.
  insert into public.staff_services (staff_id, service_id, salon_id, extra_minutes)
  select st.id, sv.id, st.salon_id,
         case when st.name = 'Núria' and sv.category = 'Color' then 10 else 0 end
  from public.staff st
  join public.services sv on sv.salon_id = st.salon_id
  where st.salon_id in (v_toni, v_montse)
    and not (st.name = 'Iván' and sv.name = 'Afeitado clásico')
    and not (st.name = 'Pau' and sv.category = 'Color');

  -- 6. Horarios, en hora local del salón (1 = lunes … 7 = domingo).
  -- Al crear un salón, un trigger le pone el horario por defecto: se cambia por el de la demo.
  delete from public.working_hours w where w.salon_id in (v_toni, v_montse);
  -- Toni: lunes a viernes 9:30-14:00 y 16:00-20:00; sábado 9:00-14:00.
  insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
  select v_toni, null::uuid, d, t.s, t.e
  from pg_catalog.generate_series(1, 5) d
  cross join (values ('09:30'::time, '14:00'::time), ('16:00'::time, '20:00'::time)) t (s, e)
  union all
  select v_toni, null::uuid, 6, '09:00'::time, '14:00'::time;
  -- Laura, horario propio: martes a sábado por la mañana.
  insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
  select v_toni, 'de57af00-0000-4000-8000-000000000012'::uuid, d, '09:30'::time, '14:00'::time
  from pg_catalog.generate_series(2, 6) d;
  -- Montse: martes a sábado 10:00-19:00 (lunes cerrado).
  insert into public.working_hours (salon_id, staff_id, weekday, starts_at, ends_at)
  select v_montse, null::uuid, d, '10:00'::time, '19:00'::time
  from pg_catalog.generate_series(2, 6) d;

  -- Un cierre y unas vacaciones, para ver cómo se muestran.
  insert into public.salon_closures (salon_id, starts_on, ends_on, name)
  values (v_montse, (pg_catalog.now() at time zone 'Europe/Madrid')::date + 21,
          (pg_catalog.now() at time zone 'Europe/Madrid')::date + 21, 'Festiu local');
  insert into public.time_off (salon_id, staff_id, during, all_day)
  values (v_toni, 'de57af00-0000-4000-8000-000000000013',
          pg_catalog.tstzrange(
            ((pg_catalog.now() at time zone 'Europe/Madrid')::date + 10)::timestamp at time zone 'Europe/Madrid',
            ((pg_catalog.now() at time zone 'Europe/Madrid')::date + 12)::timestamp at time zone 'Europe/Madrid',
            '[)'), true);

  -- 7. Clientes inventados.
  insert into public.clients (salon_id, name, phone, locale)
  values
    (v_toni, 'Marta Soler', '+34600000201', 'es'),
    (v_toni, 'Javi Ruiz', '+34600000202', 'es'),
    (v_toni, 'Lucía Pérez', '+34600000203', 'es'),
    (v_toni, 'Óscar Gil', '+34600000204', 'es'),
    (v_montse, 'Pere Vidal', '+34600000211', 'ca'),
    (v_montse, 'Carla Mas', '+34600000212', 'ca'),
    (v_montse, 'Laia Font', '+34600000213', 'ca'),
    (v_montse, 'Sara Ortega', '+34600000214', 'es');

  -- 8. Citas: de hace 2 días a dentro de 7, a horas fijas en la hora local del salón. Las
  --    pasadas quedan como hechas. Se saltan los días y horas en que el salón está cerrado.
  for v_offset in -2..7 loop
    for r in
      select * from (values
        (v_toni, 'de57af00-0000-4000-8000-000000000011'::uuid, 'de5e0000-0000-4000-8000-000000000011'::uuid, '10:00'::time, '+34600000201'),
        (v_toni, 'de57af00-0000-4000-8000-000000000011'::uuid, 'de5e0000-0000-4000-8000-000000000012'::uuid, '17:00'::time, '+34600000202'),
        (v_toni, 'de57af00-0000-4000-8000-000000000012'::uuid, 'de5e0000-0000-4000-8000-000000000013'::uuid, '11:00'::time, '+34600000203'),
        (v_toni, 'de57af00-0000-4000-8000-000000000013'::uuid, 'de5e0000-0000-4000-8000-000000000015'::uuid, '12:30'::time, '+34600000204'),
        (v_montse, 'de57af00-0000-4000-8000-000000000021'::uuid, 'de5e0000-0000-4000-8000-000000000021'::uuid, '10:30'::time, '+34600000211'),
        (v_montse, 'de57af00-0000-4000-8000-000000000023'::uuid, 'de5e0000-0000-4000-8000-000000000023'::uuid, '12:00'::time, '+34600000212'),
        (v_montse, 'de57af00-0000-4000-8000-000000000022'::uuid, 'de5e0000-0000-4000-8000-000000000022'::uuid, '16:00'::time, '+34600000213')
      ) as x (salon_id, staff_id, service_id, local_time, phone)
    loop
      -- Una de cada dos citas, alternando, para que la agenda no quede llena.
      continue when (v_offset + extract(hour from r.local_time)::integer) % 2 = 0;

      select s.time_zone into v_tz from public.salons s where s.id = r.salon_id;
      v_day := (pg_catalog.now() at time zone v_tz)::date + v_offset;
      v_dow := extract(isodow from v_day)::integer;
      -- El horario que vale es el propio del profesional si lo tiene; si no, el del salón.
      continue when not exists (
        select 1 from public.working_hours w
        join public.staff st on st.id = r.staff_id
        where w.salon_id = r.salon_id and w.weekday = v_dow
          and ((st.custom_hours and w.staff_id = st.id) or (not st.custom_hours and w.staff_id is null))
          and r.local_time >= w.starts_at and r.local_time < w.ends_at
      );
      v_start := (v_day + r.local_time) at time zone v_tz;
      -- Hoy, solo las horas que aún no han pasado.
      continue when v_offset = 0 and v_start < pg_catalog.now();

      v_minutes := app.service_minutes(r.salon_id, r.service_id, r.staff_id, false);
      v_status := case when v_offset < 0 then 'completed' else 'confirmed' end;

      insert into public.appointments (salon_id, client_id, status, source, starts_at, ends_at, locale)
      select r.salon_id, c.id, v_status, 'manual', v_start,
             v_start + pg_catalog.make_interval(mins => v_minutes), c.locale
      from public.clients c where c.salon_id = r.salon_id and c.phone = r.phone
      returning id into v_appointment;

      insert into public.appointment_items (appointment_id, salon_id, position, service_id, staff_id, service_name, duration_minutes)
      select v_appointment, r.salon_id, 1, r.service_id, r.staff_id, s.name, v_minutes
      from public.services s where s.id = r.service_id;

      insert into public.appointment_segments (appointment_id, salon_id, staff_id, during, kind)
      values (v_appointment, r.salon_id, r.staff_id,
              pg_catalog.tstzrange(v_start, v_start + pg_catalog.make_interval(mins => v_minutes), '[)'), 'active');
    end loop;
  end loop;
end;
$$;

revoke all on function app.demo_reset() from public;

comment on function app.demo_reset() is
  'Borra y vuelve a crear la demo: cuentas demo, dos peluquerías y lo que haya creado el gestor demo. Solo con el modo prueba (ADR 0012).';
